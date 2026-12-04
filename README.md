# Career Copilot

A web app where an AI agent helps **one candidate** pick vacancies, close skill gaps, write cover letters and practise mock interviews — grounded strictly in the candidate's real documents, so it never invents experience.

**Stack:** FastAPI backend + React/Vite frontend, a local LLM served by **LM Studio** (OpenAI-compatible API), the **OpenAI Agents SDK** for the ReAct agent with SQLite memory, and **LangChain + Chroma** for RAG retrieval.

## Features

- **Vacancy loading** from a URL (LinkedIn, DOU, Djinni, Work.ua) or pasted text — LinkedIn guest API, JSON-LD `JobPosting`, site-specific CSS selectors and a generic fallback parser.
- **Skill gap check** — every extracted requirement is verified against the candidate's documents. Each verdict (Match / Partial / Missing) comes with a literal evidence quote or a model-cited sentence verified in the retrieved context.
- **Cover letters** written only from verified facts, then checked by a grounding pass that rejects unsupported skills and invented "N years of experience" claims.
- **Mock interviews** — questions from a curated bank with reference key points, answers scored 0–10, weak answers automatically feed the learning plan.
- **Learning plans** with real study links (roadmap, docs, tutorials, courses, YouTube videos) built from the skill gap and weak interview answers — links come from a curated catalogue or live search, never hallucinated.
- **GitHub import** — pulls README files of public repositories into the knowledge base as extra evidence.
- **Live ReAct trace** in the chat UI — every tool call (Action) and its result (Observation) is expandable.
- **Deterministic language-level checks** — CEFR ranks (A1–C2, native) are compared in code, not by the model.

## Quick start

You need **Python 3.10–3.12**, **Node.js 18+**, and **LM Studio** running locally.

### 1. LM Studio

- Load a text model such as `qwen2.5-7b-instruct` (8k+ context recommended) and an embedding model like `nomic-embed-text-v1.5`.
- Developer tab → **Start Server** (default port `1234`).

### 2. Backend

```bash
python -m venv .venv
.venv\Scripts\activate          # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Wait for `Application startup complete` and the `[kb] indexed N chunks` line.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite opens http://localhost:5173 and proxies `/api` to the backend on port 8000. For a production build run `npm run build` — FastAPI then serves the UI itself at http://127.0.0.1:8000. To run both at once: `npm run dev:all` inside `frontend/`.

The green dot in the header means LM Studio is reachable. Copy `.env.example` to `.env` to override the LM Studio URL, model, port, `GITHUB_TOKEN` or `YOUTUBE_API_KEY`.

## Demo scenario

1. Paste a vacancy link (or the vacancy text) in the **Vacancy** panel and press *Load vacancy* — or just send it in the chat.
2. *Check my match* → `skill_gap_check` returns a Match / Partial / Missing table with evidence quotes and a score.
3. *Write cover letter* → `cover_letter_saver` saves the letter to `outputs/cover_letters/` after the grounding check.
4. *Mock interview* → the agent asks questions from the bank and `evaluate_answer` scores each answer.

If a site blocks automatic fetching (LinkedIn often does), paste the vacancy text instead — that always works.

## How the knowledge base works

RAG is built on `knowledge_base/`:

| Folder | Contents | Purpose |
|---|---|---|
| `candidate/` | `resume.md`, `projects.md`, `github_projects.md` (via GitHub import) | The single source of truth about you — skill-gap evidence and cover-letter facts |
| `interview/` | A bank of interview questions with reference key points (Python, ML, DL, RAG/LLM, backend, SQL, Docker, frontend, behavioural) | Question and scoring source for the mock interview |

Your resume alone is small, so RAG pays off when you **add real details**: edit `candidate/projects.md` with concrete technologies and results. The system will not pass off anything that is not documented. You can also add new `.md`, `.txt` or `.pdf` files from the *Knowledge base* panel — the index rebuilds automatically. Prefer markdown over two-column PDF resumes.

## Learning plan

The `learning_resources` tool (*Learning plan* button or "build a learning plan") collects topics from:

1. the **skill gap** of the loaded vacancy (missing must-haves first, then partial, then nice-to-haves);
2. **weak mock-interview answers** (score ≤ 5/10) — study links appear right after such an answer;
3. topics you name explicitly.

Links come from `knowledge_base/learning_resources.json` — a curated catalogue of 59 topics with 176 hand-picked resources (roadmaps, official docs, W3Schools, MDN, Kaggle Learn, free courses, GitHub repos). Dead links (404/410) are filtered at runtime. With `YOUTUBE_API_KEY` (free YouTube Data API quota) video search is reliable; without it the app scrapes YouTube search or falls back to a search link. For topics outside the catalogue it uses DuckDuckGo results or a search link. **The model never writes URLs itself.**

## Technology and language matching

- **Spoken-language levels are hard-coded CEFR logic**: A1 < A2 < B1 < B2 < C1 < C2 < native, plus Intermediate (B1), Upper-Intermediate (B2), Advanced/Fluent (C1) and Proficient (C2). A resume entry like `English (C1)` is compared with the vacancy requirement in code — C1 is never "weak" for a B2 requirement. A bare "good English" is treated as B2.
- **Synonym expansion**: `PostgreSQL`/`MySQL` → SQL and relational databases, `Docker` → containerization, etc. Word matching runs over **all** candidate documents, not just the vector-search hits.
- A multi-technology requirement ("Docker and Kubernetes") yields **Partial** when only part is found ("Docker or Kubernetes" → Match).
- "3+ years of Python" with Python in the resume but no documented years yields **Partial**, not Match.

## GitHub import

Pull descriptions and READMEs of your public repositories into the knowledge base:

- UI: *Knowledge base* panel → enter a username or profile link (empty = taken from the resume) → *Import from GitHub*;
- Chat: "Import my projects from GitHub" → `import_github_projects` tool.

The app fetches the 15 most recently pushed non-fork repos, strips badges/images/HTML/code blocks from READMEs, and writes everything to `knowledge_base/candidate/github_projects.md`, which is indexed immediately. Requirements about personal projects, a GitHub portfolio or open-source experience are then auto-satisfied by the imported repos — no further evidence needed. Without a token the GitHub API allows 60 requests/hour — a scopeless `GITHUB_TOKEN` in `.env` raises that. Private repos are not imported.

## Architecture

```
frontend/                 React + Vite: chat with ReAct trace, vacancy / gap / letters / KB / learning panels
  src/App.jsx             app state and SSE streaming
  src/components/         Chat, Sidebar, Markdown, LetterDialog
  src/api.js              /api/* client
app/server.py             FastAPI: SSE agent streaming, vacancy/letter/KB endpoints
app/agent.py              Agents SDK: agent + SQLiteSession + local LM Studio model
app/tools.py              8 tools: read_vacancy, skill_gap_check, cover_letter_saver,
                          interview_question, evaluate_answer, search_knowledge_base,
                          import_github_projects, learning_resources
app/github_import.py      GitHub README import into the knowledge base
app/learning.py           learning plans: catalogue, YouTube, web search, link validation
app/actions.py            tool logic over the session state
app/analysis.py           requirement extraction, evidence checks, letter + anti-fabrication, interviews
app/vacancy.py            vacancy parsing: LinkedIn guest API, JSON-LD, CSS selectors, fallback
app/rag.py                LangChain: loading, splitting, embeddings, Chroma, retrieval
```

**Why this beats a plain LLM (the report angle):**

- Facts about you come only from indexed documents. Every requirement gets an **evidence quote** — either a deterministic literal match or a sentence the model cited that code verified in the retrieved context. No evidence → *Missing*.
- Cover letters pass an **anti-fabrication check**: code scans the text for skills marked Missing and "N years of experience" claims absent from the resume, then asks the model to rewrite.
- All scoring is computed in code, not by the model; vacancies are read by a parser tool, not the model's memory.

## Tests

```bash
python -m unittest discover -s tests -v
```

Tests run fully offline — LLM calls are replaced with scripted fakes and missing third-party packages with `tests/stubs.py`. They cover vacancy parsing, evidence logic, letter grounding, RAG search and the tool chain. The full app has also been tested end-to-end against a real LM Studio server (model + embeddings) and works as described above.

## Troubleshooting

- **Red dot / "Cannot reach LM Studio"**: the LM Studio server is not running or the port differs (`LMSTUDIO_URL` in `.env`).
- **Agent does not call tools or gets confused**: increase the model context, try `qwen2.5-7b-instruct` or a larger model. The *Load vacancy* sidebar button works without the agent.
- **Orange embedding dot**: no embedding model in LM Studio — the weaker offline hashing fallback is active.
- **Slow**: `skill_gap_check` makes up to ~12 verification calls; on a local 7B model that can take a minute or two. Progress is shown in the chat.
- **Blocked sites**: LinkedIn/DOU/Djinni may return a stub or require login — paste the vacancy text instead.

## Notes

Site-specific selectors (DOU, Djinni, Work.ua) depend on those sites' markup and may need small tweaks if they change. The agent's behaviour also depends on the loaded model — a 7B instruct model with enough context works best. Use the app for reading individual public pages for personal purposes and respect the sites' terms.
