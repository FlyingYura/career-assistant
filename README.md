<div align="center">

# Career Copilot

**Find roles that fit your experience, show the work behind your résumé and practice what’s missing.**

[![Checks](https://github.com/FlyingYura/career-assistant/actions/workflows/checks.yml/badge.svg)](https://github.com/FlyingYura/career-assistant/actions/workflows/checks.yml)

[Quick start](#quick-start) · [First application](#first-application) · [Universal search](#universal-search) · [Data and backups](#data-and-backups) · [Development](#development)

</div>

![Dashboard opening the daily briefing, checking new vacancies and comparing skill mentions in Market insights](docs/briefing.gif)

*Both demos use the running app with fictional candidate data and sample job listings.*

## Start with the daily briefing

Open the **bell** or select **View briefing** on the dashboard. Review new vacancies, follow-ups, upcoming interviews and unfinished learning tasks in one place.

- **Check now** runs your saved Discover search. Without saved filters, Copilot uses your portfolio.
- **Market insights** shows how often skills appear in the latest batch of unique listings, before personal filters. It covers only the categories and sources checked.
- **Notifications → Settings** lets you opt into checks every 6, 12 or 24 hours. With Docker running, checks continue after you close the browser. Alerts appear inside the app.

## Quick start

You’ll need Docker Desktop with Compose and a Firebase web app for sign-in. If you already configured this checkout, keep your existing `firebase.ts` and `.env`.

```sh
git clone https://github.com/FlyingYura/career-assistant.git
cd career-assistant
```

1. Copy [firebase.example.ts](frontend/src/firebase.example.ts) to `frontend/src/firebase.ts`. Fill in your Firebase web configuration and set `PROJECT` in [app/auth.py](app/auth.py) to the same project ID.
2. In Firebase Authentication, authorize `localhost` and enable email/password, Google or GitHub. For GitHub, register the callback URL shown by Firebase and enter the OAuth secret only in the Firebase console.
3. Start Docker Desktop and run the following from the repository root. If upgrading an older database, read [Data and backups](#data-and-backups) first.

```sh
docker compose up -d --build
```

Open **[localhost:8000](http://localhost:8000)**. The `copilot` container serves React and FastAPI together. The `postgres` container runs PostgreSQL 17 with pgvector. For later sessions, click **Start** on the **career-assistant** group or run `docker compose start`. Use `docker compose stop` to pause both.

<details>
<summary><strong>Connect LM Studio for chat and cover letters</strong></summary>

Run LM Studio on the host. Load a tool-capable chat model such as `qwen2.5-7b-instruct` and an embedding model such as `nomic-embed-text-v1.5`. Start the server in the Developer tab. Check the connection in **Settings** and rebuild the index in **Library** if needed.

Docker connects to `http://host.docker.internal:1234/v1`. Override `DOCKER_LMSTUDIO_URL` or `TEXT_MODEL` in a local `.env` and rerun `docker compose up -d`. See [.env.example](.env.example) for optional integrations.

You can try Discover, search your workspace, check literal evidence, track applications and browse learning resources without a model.

</details>

## First application

New accounts open a short setup. Pick one or more goals, enter any job preferences you want to use, then optionally upload a résumé and sync public GitHub projects. Progress saves between steps. Your first goal sets the starting point for the dashboard checklist.

Finish or skip setup to start a one-time walkthrough of the workspace. Use **Next** and **Back** or the arrow keys to move between pages. Press **Esc** to return to the dashboard at any time.

Already signed in? Open **Account → Help → Set up your profile** to replay setup. Search Help for a feature and choose **Show me how** to walk through it. You can also search for `help filters` with **Ctrl + K** or ask the assistant “How do I upload my résumé?” without running a local model.

| Step | What to do |
| --- | --- |
| **1 · Library** | Upload a PDF, Markdown or plain-text résumé, or try the [sample résumé](examples/candidate/resume.md). GitHub sign-in lists your public repositories automatically. Select up to 15 to sync and confirm your contributions. |
| **2 · Discover** | Search DOU and Djinni by category or portfolio. Filter by city, remote work, experience and salary. Save a vacancy or paste several URLs in Vacancies, one per line. |
| **3 · Vacancies** | Run **Check match** and open each requirement to inspect the supporting text. Compare saved roles to spot recurring gaps. |
| **4 · Documents** | Choose relevant projects, edit the résumé, save a version and export DOCX or PDF. Review the draft cover letter and verify every claim before sending. |
| **5 · Applications** | Move the role through the board. Record recruiter details, interview dates and the next follow-up. |
| **6 · Interview** | Choose technical, HR, behavioral, GitHub project, vacancy-specific, system design or coding practice. Type or dictate answers, review feedback and track scores by role. |
| **7 · Learning** | Build a weekly route from missing requirements, weak answers and personal goals. Open a station for resources, a practical task and a follow-up interview. |

**Reading a match score.** Required skills count twice as much as optional ones. Partial evidence earns half credit. Missing or unverified evidence earns none. The percentage measures how much of the posting your documents support. Hiring decisions depend on more than that score.

## Universal search

Press **Ctrl + K** or **⌘ + K** anywhere. Search across roles, projects, documents, chats, interview answers and lessons. Use the arrow keys to preview a result and Enter to open it.

![Searching for Docker, filtering to Learning, opening a lesson and completing three steps on the roadmap](docs/search.gif)

| Try typing | Result |
| --- | --- |
| `/discover Python remote` | Search for remote Python roles |
| `/interview coding SQL` | Start a coding question on SQL |
| `/learn Docker` | Prefill the roadmap builder |
| `/remind tomorrow` | Set a follow-up for the active role |

For a longer task, open the **assistant** from the terminal icon. Try “Prepare me for my next interview” or “Rank vacancies”. Reopen a conversation to continue a workflow, or edit **Memory** to change the context shared across chats. You decide what to send. Copilot never submits applications or contacts recruiters.

### Find & prepare

Open a new assistant chat and choose **Find & prepare**, or ask “Find remote Python jobs, compare them, tailor my résumé and prepare interview questions.”

Copilot checks up to three new DOU or Djinni postings against your portfolio. The percentage measures how much of the posting your evidence supports. Review the ranking, gaps, résumé edits and interview questions in the chat. Choose **Save top match** to add the leading role to Vacancies, then **Use in editor** or **Start interview**. If you haven't uploaded a résumé, you can still compare roles and practice.

### Coaching

Open the daily briefing or ask “What should I do next?” The briefing highlights a saved, unsent role scoring at least 70% with verified skills and no résumé draft. It also suggests practice when at least two of your last three attempts on a topic in the same interview mode scored below 7/10, including the latest attempt. It looks back over your 30 most recent answers.

Snooze a suggestion for 24 hours, dismiss it, or adjust notification categories in **Daily briefing → Settings**. Scheduled job searches use your existing automatic check settings.

## Data and backups

Each Firebase account has a separate workspace. PostgreSQL stores applications, documents, interview history and conversations. Uploaded files and caches live under `data/users/`. Chroma indexes live in the `indexes` volume. Keep the app on localhost and protect local files and backups.

**Inspect GitHub evidence** in Library by syncing a selection and expanding a project. Skill rows link to files or notebook cells. The architecture view connects resolved local imports, matching HTTP routes and table declarations. The file outline lists detected symbols. These observations describe the project. Confirm what you contributed before using it in an application.

Each sync samples up to 32 source and manifest files per public repository, reusing unchanged file analyses. Supported inputs include Python, JavaScript, TypeScript, Java, C#, Go, SQL and Python notebooks. The scanner never runs project code. Dynamic routes, generated files and code outside the sample can be missed. Portfolio matching uses detected implementations and configuration or test files. README mentions and dependency declarations alone do not count as skill matches.

Sign-in and token verification require internet access. Job boards, GitHub and online resources receive requests when used. Browser dictation may send audio to your browser provider.

<details>
<summary><strong>Back up or upgrade an existing installation</strong></summary>

Save the mounted `data/`, `knowledge_base/` and `outputs/` folders and make a database dump.

```sh
docker compose exec postgres pg_dump -U postgres -Fc -d career -f /tmp/career.dump
docker compose cp postgres:/tmp/career.dump ./data/career.dump
```

Preserve the `pgdata` and `credentials` volumes together. **Avoid `docker compose down -v`**, which deletes volumes. Desktop database tools can reach the `career` database on `127.0.0.1:5433`.

Fresh volumes enable pgvector automatically. For an older PostgreSQL 17 volume, enable it once before starting the updated app.

```sh
docker compose up -d --wait postgres
docker compose exec -T postgres psql -U postgres -d career -c "CREATE EXTENSION IF NOT EXISTS vector"
```

Stop other SQLite writers before migration. Startup applies [Alembic migrations](migrations/postgres) and imports existing SQLite data once, keeping the originals. To access the original single-user workspace, set `FIREBASE_OWNER_UID` in `.env` to your UID from Settings. Run `docker compose up -d` and reopen the original browser and address. This switches workspaces without merging them.

</details>

## Development

Use Python 3.12 and Node.js 22.12+. Configure Firebase as above, stop the Docker app to free port 8000, then create and activate a virtual environment.

```sh
python -m venv .venv
# PowerShell: .\.venv\Scripts\Activate.ps1
# macOS or Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
cd frontend
npm ci
npm run dev:all
```

Vite serves [localhost:5173](http://localhost:5173) and proxies FastAPI. Native Python defaults to SQLite. For PostgreSQL, enable pgvector and set `COPILOT_DATABASE_URL` in `.env` using the `postgresql+psycopg` driver.

**Run checks from the repository root** with the virtual environment active.

```sh
python -m unittest tests.test_briefing tests.test_workspace_search tests.test_copilot tests.test_matching
python -m unittest tests.test_offline
python -m evaluations.run
cd frontend
npm run build
npx playwright install chromium
npm test
```

Browser tests use an isolated API on port 8317 and scripted model responses. Windows uses Microsoft Edge. See [CI](.github/workflows/checks.yml) for PostgreSQL checks and the Docker build.
