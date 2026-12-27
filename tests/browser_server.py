"""Run the built UI against real FastAPI, Chroma and SQLite with synthetic inputs."""
import sys
import shutil
import tempfile
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import config, llm, learning, auth
from fastapi import HTTPException

sandbox = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
config.DATA_DIR = config.OUTPUT_DIR = Path(sandbox.name)
config.KB_DIR = config.DATA_DIR / "kb"
config.CANDIDATE_NAME = ""
config.OWNER_UID = "browser-fixture"


def verify_fixture(token):
    if token != "fixture-token":
        raise HTTPException(401)
    return "browser-fixture"


auth.verify = verify_fixture
shutil.copytree(config.ROOT / "examples/candidate", config.KB_DIR / "candidate")
shutil.copytree(config.ROOT / "knowledge_base/interview", config.KB_DIR / "interview")


def offline(*args, **kwargs):
    raise ConnectionError("Offline test")


def scripted(system, *args, **kwargs):
    if system == analysis.EVAL_SYSTEM:
        return {"score": 7, "tip": "Include a failure case."}
    return offline()


from app import analysis, vacancy, job_search, github_import
with (config.KB_DIR / "candidate/resume.md").open("a", encoding="utf8") as profile:
    profile.write("\n## Relevant project: City Map\n- Displays local landmarks.\n")
(config.KB_DIR / "candidate/github_projects.md").write_text(
    "# GitHub projects\n## BookIndex\nRepository: https://github.com/example/BookIndex. Main language: Python.\n"
    "Description: Book database.\nREADME:\nA searchable catalogue of books with a Python API.\n"
    "**Features**\n- PostgreSQL full-text search supports author and title filters.\n"
    "**Installation**\nRun the development server with the following command.\n",
    encoding="utf8")


def fake_job(url):
    if "broken" in url:
        raise vacancy.VacancyError("Unavailable")
    title = url.rsplit("/", 1)[-1]
    return dict(title=title, url=url, source_type="web", company="Example",
                text=title + "\nWe seek a developer with Python, PostgreSQL and Docker experience for a small product team.")


def sample_feed(source, category, window):
    remote = source == "DOU"
    return [dict(source=source, title=category + " Engineer", company="Example" if remote else "Studio",
                 url="https://jobs.dou.ua/companies/example/vacancies/1/" if remote else "https://djinni.co/jobs/2-engineer/",
                 location="Київ" if remote else "Lviv", cities=["Київ" if remote else "Lviv"],
                 formats=["Remote" if remote else "Hybrid"], employment=["Full-time" if remote else "Part-time"],
                 english="B2" if remote else "C1", industry="Fintech" if remote else "Education",
                 remote=remote, salary="$2000–4000" if remote else "",
                 ceiling=4000 if remote else None, date="2026-12-15", years=2 if remote else 5,
                 description="Develop Python services for PostgreSQL and maintain automated tests." +
                             ("" if remote else " Work with a Kyiv team on Redis."))]


def github_fixture(path, params=None):
    if path == "/user/12345":
        return {"id": 12345, "login": "example-dev"}
    if path == "/repos/example-dev/search-tool/git/trees/main":
        return {"tree": [{"type": "blob", "path": p} for p in ("api.py", "view.ts")]}
    if path == "/users/example-dev/repos":
        return [{"name": "search-tool", "default_branch": "main", "pushed_at": "2026-02-01"}, {"name": "forked", "fork": True},
                {"name": "private", "private": True}]
    if path == "/users/other-dev/repos":
        return [{"name": "other-project"}]
    raise github_import.GitHubError("GitHub user not found.")


github_import._api_json = github_fixture
github_import._get_text = lambda url: ('fetch("/search")' if url.endswith(".ts") else
                                       'from fastapi import FastAPI\napp = FastAPI()\n@app.get("/search")\ndef search(): pass')
job_search.fetch = sample_feed
vacancy.fetch_vacancy = fake_job
llm.list_models = offline
llm.chat_json = scripted
llm.chat = lambda *a, **kw: "Dear Hiring Team, I have 12 years of Kubernetes experience."
# Exercise the real per-thread session store without requiring a running LLM.
from app import agent


async def fixture_chat(state, message):
    memory = agent.chat_memory(state.chat_id)
    earlier = await memory.get_items()
    await memory.add_items([{"role": "user", "content": message}])
    return "Previous: " + (earlier[-1]["content"] if earlier else "none")


agent.run_chat = fixture_chat
uvicorn.run("app.server:app", host="127.0.0.1", port=8317, log_level="warning")
