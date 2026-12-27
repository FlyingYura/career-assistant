import asyncio
from contextlib import asynccontextmanager
import json
import queue
import logging
from time import monotonic
import re
import shutil
from threading import Lock
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import actions, analysis, auth, config, github_import, llm, rag
from . import storage, workflow, projects, job_search, briefing
from .state import AppState
from .vacancy import VacancyError

STATES: dict[tuple, AppState] = {}
_init_lock = Lock()


def cached_state(sid):
    key = (config.account.get(), sid)
    with _init_lock:
        if key not in STATES:
            STATES[key] = storage.restore(sid)
    return STATES[key]


def get_state(session_id: str) -> AppState:
    sid = "main" if config.account.get() else re.sub(r"[^A-Za-z0-9_-]", "", session_id)[:64] or "default"
    state = cached_state(sid)
    state.invalidate(getattr(rag.current(), "version", ""))
    return state


def due_accounts():
    stamp = briefing.now()
    if config.USE_POSTGRES:
        from . import postgres
        from sqlalchemy import select
        ws = postgres.Workspace
        watch = ws.context["watch"]
        with postgres.Session(postgres.engine()) as db:
            rows = db.execute(select(ws.account, ws.sid).where(
                watch["hours"].as_integer() > 0, watch["next"].as_integer() <= stamp)).all()
        return [(None if owner == "legacy" else owner, sid) for owner, sid in rows]
    # The native SQLite fallback schedules workspaces loaded in this process.
    with _init_lock:
        return [key for key, state in STATES.items()
                if state.watch.get("hours") and state.watch.get("next", 0) <= stamp]


def check_account(owner, sid):
    context = config.account.set(owner)
    try:
        briefing.refresh(cached_state(sid), scheduled=True)
    finally:
        config.account.reset(context)


async def monitor():
    while True:
        try:
            for owner, sid in await asyncio.to_thread(due_accounts):
                try:
                    await asyncio.to_thread(check_account, owner, sid)
                except Exception:
                    logging.getLogger("uvicorn.error").exception("Scheduled job check failed")
        except Exception:
            logging.getLogger("uvicorn.error").exception("Cannot load scheduled checks")
        await asyncio.sleep(60)


def prepare_workspace():
    kb = rag.current()
    with kb.init_lock:
        if kb.store is None:
            interview = config.kb_dir() / "interview"
            if config.account.get() and not interview.exists():
                # Seed only the bundled questions, never another account's uploaded files.
                shutil.copytree(Path(__file__).parent / "interview_defaults", interview)
            for folder in (config.kb_dir() / "candidate", interview, config.output_dir()):
                folder.mkdir(parents=True, exist_ok=True)
            kb.build()


@asynccontextmanager
async def lifespan(_app):
    if config.USE_POSTGRES:
        from . import postgres
        for attempt in range(30):
            try:
                with postgres.engine().connect():
                    break
            except postgres.OperationalError:
                if attempt == 29:
                    raise
                await asyncio.sleep(1)
        await asyncio.to_thread(postgres.initialize)
    timer = asyncio.create_task(monitor())
    try:
        yield
    finally:
        timer.cancel()
        await asyncio.gather(timer, return_exceptions=True)
        if config.USE_POSTGRES:
            await postgres.async_engine().dispose()
            postgres.engine().dispose()


app = FastAPI(title="Career Copilot", lifespan=lifespan)


@app.middleware("http")
async def authenticate(request, call_next):
    path = request.scope["path"]
    if path == "/" or path.startswith("/assets/"):
        return await call_next(request)
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    try:
        if scheme.lower() != "bearer" or not token:
            raise HTTPException(401, "Please sign in.", headers={"WWW-Authenticate": "Bearer"})
        uid = await asyncio.to_thread(auth.verify, token)
    except HTTPException as exc:
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)
    context = config.account.set(auth.account_key(uid))
    try:
        await asyncio.to_thread(prepare_workspace)
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response
    finally:
        config.account.reset(context)


@app.middleware("http")
async def measure(request, call_next):
    start = monotonic()
    response = await call_next(request)
    logging.getLogger("uvicorn.error").info(json.dumps(dict(
        route=getattr(request.scope.get("route"), "path", ""), status=response.status_code,
        ms=round((monotonic()-start)*1000))))
    return response


@app.get("/api/briefing")
def get_briefing(session_id: str):
    return briefing.view(get_state(session_id))


@app.post("/api/briefing")
def update_briefing(req: briefing.Request):
    state = get_state(req.session_id)
    briefing.change(state, req)
    return briefing.view(state)


@app.get("/api/discover/categories")
def discover_categories():
    return list(job_search.CATEGORIES)


@app.post("/api/discover")
def discover(query: job_search.Search):
    if query.category is not None and query.category not in job_search.CATEGORIES:
        raise HTTPException(422, "Unknown category")
    state = get_state(query.session_id)
    return job_search.discover(query, state.profile, state.projects)


@app.get("/api/resume/source")
def resume_source():
    source = analysis.resume_source()
    return source if source["text"] else {"text": workflow.resume_text()}


@app.get("/api/profile/skills")
def portfolio_skills(session_id: str):
    state = get_state(session_id)
    return job_search.portfolio_skills(state.profile, state.projects)


@app.get("/api/projects")
def project_list(username: str = "", github_id: str = ""):
    try:
        if github_id:
            username = github_import.login_from_id(github_id)
        user, repos = projects.listing(username)
        return dict(user=user, repos=[r["name"] for r in repos])
    except github_import.GitHubError as exc:
        raise HTTPException(400, str(exc))


@app.post("/api/workspace")
def workspace(cmd: workflow.Command):
    state = get_state(cmd.session_id)
    if not state.busy.acquire(False):
        raise HTTPException(409, "The workspace is busy.")
    try:
        workflow.execute(state, cmd)
        storage.save(state)
        return state.public()
    except (ValueError, github_import.GitHubError) as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, friendly_error(exc))
    finally:
        state.busy.release()


class ChatRequest(BaseModel):
    session_id: str
    message: str
    thread: str | None = None


@app.post("/api/workspace/search")
def workspace_search(req: ChatRequest):
    from .workspace_search import search
    return search(get_state(req.session_id), req.message)


@app.post("/api/chats/search")
def search_chats(req: ChatRequest):
    state = get_state(req.session_id)
    needle = req.message.strip()[:200].casefold()
    return list({m["thread"] for m in state.transcript if needle in m["text"].casefold()})


@app.delete("/api/chats/{thread}")
async def remove_chat(thread: str, session_id: str):
    from uuid import uuid4
    from .agent import chat_memory
    state = await asyncio.to_thread(get_state, session_id)
    if not state.busy.acquire(False):
        raise HTTPException(409, "The workspace is busy.")
    try:
        if thread not in state.chats:
            raise HTTPException(404, "Conversation unavailable.")
        await chat_memory(thread).clear_session()
        del state.chats[thread]
        state.transcript = [m for m in state.transcript if m["thread"] != thread]
        if state.chat_id == thread:
            state.chat_id = uuid4().hex
        await asyncio.to_thread(storage.save, state)
        return state.public()
    finally:
        state.busy.release()


class VacancyRequest(BaseModel):
    session_id: str
    source: str


def sse(event: dict) -> str:
    return "data: " + json.dumps(event, ensure_ascii=False) + "\n\n"


def friendly_error(exc: Exception) -> str:
    name = type(exc).__name__
    if "Connection" in name or "Timeout" in name:
        return (f"Cannot reach LM Studio at {config.LMSTUDIO_URL}. Start the local server "
                "(Developer tab > Start Server) and make sure a model is loaded.")
    return f"{name}: {exc}"


DIST = config.ROOT / "frontend" / "dist"
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

HINT = ("<h2>Career Copilot API is running</h2><p>Open the interface with: <code>cd frontend</code>, "
        "<code>npm install</code>, <code>npm run dev</code> (it opens http://localhost:5173).</p>")


@app.get("/")
async def index():
    page = DIST / "index.html"
    return FileResponse(page) if page.is_file() else HTMLResponse(HINT)


@app.get("/api/status")
async def status():
    info = {"lmstudio": False, "model": "", "embedding": rag.current().embedding_mode, "embedding_note": rag.current().embedding_note,
            "chunks": rag.current().chunk_count, "error": ""}
    try:
        models = await asyncio.to_thread(llm.list_models)
        info["lmstudio"] = True
        info["model"] = llm.pick_text_model(models)
    except Exception as exc:
        info["error"] = friendly_error(exc)
    return info


@app.get("/api/state")
def state_snapshot(session_id: str):
    return get_state(session_id).public()


@app.post("/api/chat")
async def chat(req: ChatRequest):
    state = await asyncio.to_thread(get_state, req.session_id)
    message = req.message.strip()[:20000]
    if not message:
        raise HTTPException(400, "Empty message")
    if not state.busy.acquire(False):
        raise HTTPException(409, "The assistant is still working on the previous message.")

    if req.thread is not None and req.thread != state.chat_id:
        state.busy.release()
        raise HTTPException(409, "Conversation changed in another tab. Refresh before sending.")
    events: queue.Queue = queue.Queue()

    async def stream():
        try:
            state.emit = events.put
            from . import agent
            task = asyncio.create_task(agent.run_chat(state, message))
            try:
                while not task.done():
                    while not events.empty():
                        yield sse(events.get_nowait())
                    await asyncio.sleep(0.1)
                while not events.empty():
                    yield sse(events.get_nowait())
                try:
                    text = task.result()
                    state.record_chat(message, text)
                    await asyncio.to_thread(storage.save, state)
                    yield sse({"type": "final", "text": text, "state": state.public()})
                except Exception as exc:
                    await asyncio.to_thread(storage.save, state)
                    yield sse({"type": "error", "message": friendly_error(exc), "state": state.public()})
            finally:
                state.emit = lambda _e: None
                if not task.done():
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
        finally:
            state.busy.release()

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/vacancy")
async def load_vacancy(req: VacancyRequest):
    state = await asyncio.to_thread(get_state, req.session_id)
    try:
        if not state.busy.acquire(False):
            raise VacancyError("The workspace is busy.")
        try:
            loaded, failures = await asyncio.to_thread(actions.load_batch, state, req.source)
            await asyncio.to_thread(storage.save, state)
        finally:
            state.busy.release()
    except VacancyError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, friendly_error(exc))
    return {**state.public(), "loaded": len(loaded), "failures": failures}


@app.get("/api/letters/{filename}")
async def letter_text(filename: str):
    path = config.output_dir() / Path(filename).name
    if not path.is_file():
        raise HTTPException(404, "Letter not found")
    return PlainTextResponse(path.read_text(encoding="utf-8"))


@app.get("/api/letters/{filename}/download")
async def letter_download(filename: str):
    path = config.output_dir() / Path(filename).name
    if not path.is_file():
        raise HTTPException(404, "Letter not found")
    return FileResponse(path, filename=path.name, media_type="text/plain")


def kb_listing() -> dict:
    return {"version": getattr(rag.current(), "version", ""), "files": rag.current().files(), "chunks": rag.current().chunk_count, "embedding": rag.current().embedding_mode,
            "embedding_note": rag.current().embedding_note}


@app.get("/api/kb")
async def kb_info():
    return kb_listing()


@app.post("/api/kb/upload")
async def kb_upload(kb: str = Form(...), file: UploadFile = File(...)):
    if kb not in rag.KB_FOLDERS:
        raise HTTPException(400, "kb must be 'candidate' or 'interview'")
    name = Path(file.filename or "").name
    if Path(name).suffix.lower() not in (".md", ".txt", ".pdf"):
        raise HTTPException(400, "Only .md, .txt and .pdf files are supported")
    data = await file.read()
    if len(data) > 5_000_000:
        raise HTTPException(400, "File is larger than 5 MB")
    (config.kb_dir() / kb / name).write_bytes(data)
    await asyncio.to_thread(rag.current().build)
    return kb_listing()


@app.delete("/api/kb/{kb}/{filename}")
async def kb_delete(kb: str, filename: str):
    if kb not in rag.KB_FOLDERS:
        raise HTTPException(400, "Unknown knowledge base")
    path = config.kb_dir() / kb / Path(filename).name
    if not path.is_file():
        raise HTTPException(404, "File not found")
    path.unlink()
    await asyncio.to_thread(rag.current().build)
    return kb_listing()


class GithubRequest(BaseModel):
    session_id: str = 'default'
    username: str = ""
    max_repos: int = 15


@app.post("/api/github/import")
def github_import_endpoint(req: GithubRequest):
    state = get_state(req.session_id)
    if not state.busy.acquire(False):
        raise HTTPException(409, "The workspace is busy.")
    try:
        result = actions.import_github(req.username, req.max_repos, state=state)
        state.invalidate(rag.current().version)
        storage.save(state)
        return {**kb_listing(), "result": result}
    except github_import.GitHubError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(500, friendly_error(exc))
    finally:
        state.busy.release()


@app.post("/api/kb/reindex")
async def kb_reindex():
    await asyncio.to_thread(rag.current().build, True)
    return kb_listing()
