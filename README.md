<div align="center">

# Career Copilot

**Compare job openings against your own work, tailor a résumé, and practice the interview.**

[![Checks](https://github.com/FlyingYura/career-assistant/actions/workflows/checks.yml/badge.svg)](https://github.com/FlyingYura/career-assistant/actions/workflows/checks.yml)
![Python](https://img.shields.io/badge/Python-3.12-14343b?style=flat-square)
![React](https://img.shields.io/badge/React-TypeScript-14343b?style=flat-square)
![LM Studio](https://img.shields.io/badge/LM_Studio-local_AI-357c84?style=flat-square)

[Tour](#tour) · [Quick start](#quick-start) · [How matching works](#how-matching-works) · [Development](#development)

</div>

![Dark dashboard showing job counts, recent applications and recurring skill gaps](docs/dashboard.png)

## Tour

Career Copilot gives each Firebase account its own local job search workspace. Start with a résumé and a few job descriptions. You can see which requirements your documents support, which skills come up across several roles, and where to spend your next study session.

| Compare vacancies | Track applications |
| :--- | :--- |
| [![Two columns showing the evidence for a Python requirement and a ranked list of roles](docs/comparison.png)](docs/comparison.png) | [![Application board with draggable role cards, notes and stage counts](docs/applications.png)](docs/applications.png) |
| Expand a requirement to read its evidence and source. | Move cards between stages and set follow-up reminders. |

<details>
<summary>View the mobile layout in light mode</summary>
<br>
<img src="docs/mobile.png" width="320" alt="Mobile dashboard with light theme and particle sculpture">
</details>

*Screenshots use fictional application data. Select a screenshot to see the full layout.*

### Navigate and personalize your workspace

Open **Universal search** with **Ctrl + K** (Windows/Linux), **⌘ + K** (Mac) or the magnifying glass in the header. Search vacancy descriptions, imported projects, interview answers, learning topics, résumés, cover letters and conversations. Pick a section to narrow the results. Use **↑ / ↓** to preview a result, **Enter** to open it, **Tab** for its actions and **Esc** to close search.

Try **containerization** to find related Docker content. Exact matches use the workspace text. Related results use technology synonyms and, when available, the local MiniLM model. For speed, the model compares short excerpts from up to 96 additional records per query. Search runs without LM Studio. The app and local backend must be running.

Open search with an empty field to revisit recent items and favorites. Type **/** for commands.

| Command | Destination |
| --- | --- |
| `/discover` | Vacancy search |
| `/resume` | Résumé editor |
| `/interview` | Start or resume an interview |
| `/github` | Repository library |
| `/applications` | Application tracker |
| `/settings` | Language, GitHub and model settings |
| `/appearance` | Personalization |
| `/chat` or `/new` | Open the assistant or start a separate conversation |
| `/interview coding SQL` | Start SQL coding practice |
| `/discover Python remote` | Look for remote Python roles |
| `/learn Docker` | Open the roadmap builder with Docker filled in |
| `/match`, `/tailor`, `/letter` | Check the active role, tailor your résumé or draft a letter |
| `/compare` or `/weaknesses` | Jump to vacancy comparisons or interview analytics |
| `/remind tomorrow` | Set the active role’s follow-up date. You can also enter YYYY-MM-DD. |
| `/theme light` | Switch to light, dark or system appearance |

Search saved roles with **@**, skills with **#**, or type **?** followed by a question to draft a message in the assistant. With a command selected, use **Favorite** or assign **Alt + 1–9** while the palette is open. Favorites, recent commands and shortcuts stay in this browser for your account.

### Assistant conversations

The terminal icon opens a full-page assistant. Start a **New chat** to keep separate histories. A conversation appears in the list after its first successful answer. Search by title or message, pin a conversation, rename it or reopen it to continue with its model memory. Reopening a conversation restores its linked vacancy when available. Deleting a conversation also clears its model memory. Unsent drafts last until you reload. Type a slash command in the composer to preview it in the palette.

Select the **Career Copilot** logo to return to the dashboard. Open the initials menu to access Profile, Personalization, Settings, Help or Sign out.

In **Personalization**, choose a theme, accent color, contrast and animation intensity. Preferences stay in this browser. The device’s reduced-motion setting takes priority.

On the dashboard, drag the Möbius strip or focus it and use the arrow keys. Select a technology under **Explore skills** to prefill the learning roadmap. The shortcuts prioritize skill gaps and repository languages, then offer common study topics.

### Guided work in Copilot

Use **Memory** in the assistant for editable notes that apply across conversations. Copilot also reads your current profile, application history, project summaries, recent scores and learning progress. Removing a note changes future context. It leaves past conversations intact.

Try these requests in chat or Ctrl + K.

| Request | What happens |
|---|---|
| Prepare everything I need to apply for this vacancy | Reviews requirements, prepares résumé edits and a cover letter, and proposes interview questions |
| Prepare me for my next interview | Uses the nearest upcoming tracked interview or your active role, then checks gaps and weak answers |
| Find remote junior ML jobs | Searches DOU and Djinni and shortlists new results using your portfolio |
| Rank vacancies | Compares open saved roles using the existing evidence scores |
| Portfolio audit | Checks project evidence and suggests improvements |
| Career gaps | Counts recurring gaps across saved roles |
| Create a two-week study plan for Docker | Previews a roadmap before you replace your existing plan |
| Weekly review | Summarizes applications, practice and overdue follow-ups |

A workflow saves each completed step in the conversation. Cancellation takes effect between steps. Reopen an interrupted workflow and choose **Resume workflow** to retry. Review suggestions before moving them into Documents or starting practice. Copilot does not submit applications or contact recruiters.

The palette also accepts `practice SQL`, `applied today`, `follow up Friday`, `resume for Example`, `/note Ask about onboarding`, `/stage Applied` and `/topic Docker`. Paste a vacancy or public GitHub repository URL for quick capture. Highlight text and press Ctrl + K to draft a question about it. Use the arrow keys to preview a result and Tab to reach its actions. English command patterns work without a model. Drafting a letter and free-form chat require LM Studio.

### Daily briefing and vacancy alerts

Open the bell, **View briefing** on the dashboard, or **Daily briefing** in the assistant. **Today** brings together jobs, follow-ups, interviews in the next seven days, learning tasks, score changes and project suggestions. Use **Check now** for a single search. Snooze an alert for 24 hours or dismiss it for 90 days. **Restore hidden alerts** clears both choices.

1. Save filters in **Discover** for the category or portfolio search you want to monitor. Without saved filters, checks use your portfolio. Profile experience limits still apply.
2. Open **Notifications → Settings** and choose 6, 12 or 24 hours. Automatic checks are off by default. You can mute individual alert types.
3. Keep the backend running. In Docker, PostgreSQL stores the schedule and the server picks up overdue checks after startup, even with the browser closed. The native SQLite fallback checks workspaces loaded since startup. Alerts appear inside the app only.

The monitor groups listings by company and title, shows up to 60 current matches first seen within seven days and remembers matches for 30 days. Each check can verify up to three saved DOU or Djinni listings missing from the feeds. A missing listing alone never closes an application. Check the original posting before updating your status.

**Market insights** counts skill mentions in the latest deduplicated board sample before personal filters. The sample covers the categories and sources checked, so these percentages apply only to those listings. Failed checks preserve the previous sample.

### Try a first application

1. **Library** — Upload a résumé as Markdown, plain text or PDF. You can try the [sample résumé](examples/candidate/resume.md) first. Select up to 15 public GitHub repositories to inspect their READMEs, dependencies and source files.
2. **Discover** — Search recent DOU and Djinni listings by category or choose **My portfolio**. Click **Save vacancy** to import the full posting into **Vacancies**, then run **Check match** to compare roles. You can also paste one job URL per line or separate full descriptions with `---` on its own line.
3. **Documents** — Choose **Tailor résumé**, expand **Relevant projects** to adjust the selection and edit the draft directly. Copilot turns README details into action bullets under readable project titles. Confirm that the work described is yours. The first run may take longer while the local model drafts and caches project entries. Preview the result, download an editable DOCX or choose **Print / PDF**. Open the **Cover letters** tab to generate a letter. Letters with unresolved warnings stay in review.
4. **Interview** — Practice a question about the role or one of your projects. Type or dictate an answer, then review the score and feedback.
5. **Learning** — Turn missing skills and weak interview answers into a study plan. Try a practical task and submit your solution for feedback. Copilot reads the submission without running it.

Drag the particle Möbius strip on the dashboard to rotate it, or pause its motion. The assistant drawer is available on every page. **Settings** switches the interface between English, Ukrainian, German, Spanish and Polish. The assistant, dictation and generated documents use English.

### Professional career tools

- **Documents** lets you edit a tailored or general résumé directly on the page. Select text to change its font, size, color or emphasis. Use the paragraph menu for headings and bullets. The toolbar also supports alignment, undo and redo. Pasted text adopts the document’s formatting.
- **Source text** opens a plain-text view and section reordering tools. Use `##` for sections, `###` for roles or projects, and `-` for bullets. Editing a line here can reset its inline formatting. Use the visual editor to preserve styled text.
- **Save version** stores the text, template and formatting in your workspace. General and role-specific résumés have independent histories. **Load into editor** restores an earlier version for review. Save important edits before leaving the page. Print / PDF and DOCX export your current edits, including unsaved changes.
- **Applications** records stage changes and dates. Save recruiter contact details, priority, interview date and next action alongside your notes. Search by role, company, contact or notes and filter by priority, overdue follow-ups or upcoming interviews.
- **Interview** offers Technical, HR, Behavioral, GitHub project discussion, Vacancy-specific, System design and Coding modes. Choose an imported repository for a project discussion or select a saved role for vacancy questions. Leave the topic blank for automatic selection. During practice, use **Change mode** or **Change topic** to request a new question. The local model reviews coding answers without executing submitted code.
- **Adaptive follow-ups** use your last scored answer for the same mode, role and project. Scores below 6 revisit fundamentals, 6–7 prompt an application and 8–10 add a challenge. The role switch filters both analytics and history.
- **Shared study material** lives in `app/interview_bank/` and `app/study_guides.json`. Each workspace keeps its own uploaded questions and personal evidence. Shared guides supply practice exercises and are searchable alongside interview materials.
- **Learning** combines requested topics, gaps from the current vacancy, recent weak interview topics and profile goals. Choose one to five topics per week and build a plan. Click a topic to jump to its exercise. Complete all three study checks to finish a topic. Rebuild the plan after new interview results to update priorities.

### Finding jobs

**Discover** checks the latest DOU RSS entries and the first public Djinni results page for each selected category. It refreshes every five minutes while open. Follow a board link to see more listings or check whether a role is still open.

**Profile** guides you through an optional résumé upload, GitHub selection and career goals. Reopen setup from Profile at any time. Sync existing projects again to see language file counts, README highlights, tests, CI, documentation, Docker and migrations in Library. These signals describe the repository. Confirm your own contributions separately.

**My portfolio** picks up to two categories from your target role and skills. Only category names go to the boards during search. **Save filters** remembers your mode, categories and filters for your workspace. Saved salary filters take precedence over the profile salary default. Overview recommends up to three matching vacancies you haven't saved.

**Preferred city** in Profile limits Overview and My portfolio to jobs listing that city, even if Discover has a different saved city. Check **Include remote jobs outside my city** to include jobs explicitly marked remote, including ones without a listed city. Hybrid and office jobs still need a local match. Leave the city blank to use your Discover filters.

**Experience limits** apply before ranking. Overview and My portfolio exclude roles that ask for more experience than your profile lists. At zero years, only roles with a zero minimum or a clear beginner signal qualify. Senior titles and positive requirements take precedence over beginner labels. Set the Discover slider to zero to use the same entry-level rule in category searches.

**Match details** shows a weighted score for skill coverage (35), portfolio similarity (25), experience (20), English (10) and target title (10). Missing criteria are omitted and the remaining weights are normalized. A high score with limited evidence deserves a closer look. Use **Check match** on the full vacancy to review supporting evidence.

Docker bundles MiniLM for local semantic matching. PostgreSQL uses pgvector for cosine similarity and caches only public listing embeddings, pruning entries older than seven days on subsequent searches. Chroma continues to handle document retrieval. Without MiniLM, ranking uses skill and project overlap. Native users can install `matching-requirements.txt` alongside the main dependencies and set `CAREER_MINILM=1` to enable the model. The first use downloads the model.

Set **My experience** to the years you have and **Salary target** to your desired monthly USD pay. The salary filter compares the highest published figure with your target. Experience can be estimated from posting text. Clear **Include missing values** to exclude listings with missing information for an active slider.

Open as many filter sections as you need. Each stays open until you close it. **Search** checks position and company separately. Keywords match the job title and description, and excluded words remove a listing. **City & work format** checks the listed location, including common English and Ukrainian names for the same city. Multiple choices within one group match any selected option. Filters across groups apply together. Some listings omit details such as English level or industry and will disappear when you filter on those fields.

## Quick start

On a fresh checkout, copy [firebase.example.ts](frontend/src/firebase.example.ts) to `frontend/src/firebase.ts` before building. Enter your Firebase web app configuration in the copy and set `PROJECT` in [app/auth.py](app/auth.py) to the same project ID. Git ignores the local copy. If you already have a configured file, keep it.

### Docker Desktop

**Upgrading an existing PostgreSQL 17 volume** — Back up the database first. Before starting the updated app, run these commands once to enable pgvector. Fresh volumes enable it automatically.

```sh
docker compose up -d --wait postgres
docker compose exec -T postgres psql -U postgres -d career -c "CREATE EXTENSION IF NOT EXISTS vector"
```

For an external PostgreSQL server, provision the vector extension in the target database before running Alembic.

Start Docker Desktop. From the repository root, run `docker compose up -d --build` and open [Career Copilot](http://localhost:8000). For later sessions, press **Start** on the **career-assistant** group. The group runs the website and API together in **copilot** and PostgreSQL 17 in **postgres**. LM Studio runs separately on the host.

Compose creates a dedicated database and generates a password in a private Docker volume. The app uses the non-admin role `copilot`. For desktop tools such as pgAdmin, the `career` database is available on `127.0.0.1:5433`. This leaves port 5432 free for a separate local PostgreSQL installation. Use a dedicated read-only login for browsing the tables under **Databases → career → Schemas → public → Tables**.

### Native development

Set `COPILOT_DATABASE_URL` in your local `.env` to a dedicated PostgreSQL database using the `postgresql+psycopg` driver to run natively with PostgreSQL. Without this setting, native Python uses the previous SQLite storage. Docker uses its own storage. Avoid running both copies against the same files.

Install **Python 3.12** and **Node.js 22.12+**. Run the following from a terminal.

```sh
git clone https://github.com/FlyingYura/career-assistant.git
cd career-assistant
python -m venv .venv
```

Activate the environment in PowerShell with `.\.venv\Scripts\Activate.ps1` or on macOS and Linux with `source .venv/bin/activate`.

```sh
python -m pip install -r requirements.txt
cd frontend
npm ci
npm run build
cd ..
python run.py
```

Open **[127.0.0.1:8000](http://127.0.0.1:8000)** after startup. FastAPI serves the built interface and API together. For later sessions, activate the environment and run `python run.py`.

### Sign in

Open **[localhost:8000](http://localhost:8000)** and use GitHub, Google or email and password. Use **Settings** to find your Firebase UID or sign out. Firebase handles sign-in and password reset. The API checks each ID token against Google's public signing keys. Internet access is required for sign-in and key refresh.

Enable the desired providers in **Firebase Authentication → Sign-in method** and authorize your hostname under **Settings → Authorized domains**. For GitHub, use the callback shown by Firebase and enter the OAuth secret only in the Firebase console.

**Returning from the single-user version** — New accounts start with an empty personal workspace and the bundled interview questions. To access the original local files, sign in, copy your UID from Settings and add `FIREBASE_OWNER_UID=your-uid` to the repository's local `.env`. Run `docker compose up -d` and refresh the same browser and address you used before authentication. This switches that account to the original storage and browser session. It does not merge data. Removing the setting and recreating the container restores access to the separate account workspace.

If GitHub uses the same email as an existing account, sign in with the original method and choose **Settings → Link GitHub**. This keeps the same Firebase UID and workspace. Accounts with separate UIDs are never merged automatically.

After GitHub sign-in or linking, open **Library** to see public repositories automatically. Copilot uses your GitHub account ID to find your current username, including after a rename. Select up to 15 projects and choose **Sync selected** to replace the previous import. You can still enter another public username or switch back with **Use linked GitHub**.

### Connect a local model

In LM Studio, load a chat model that supports tool calls, such as `qwen2.5-7b-instruct`, and an embedding model such as `nomic-embed-text-v1.5`. Start the server in the Developer tab. Check **Settings** in Copilot and rebuild the index in **Library** if you started the embedding model after the app.

The default endpoint is `http://127.0.0.1:1234/v1`. Copy [`.env.example`](.env.example) to `.env` to override model settings or supply optional GitHub and YouTube API keys.

Without LM Studio, you can still track applications, extract keywords, check literal evidence, assemble a résumé from existing text and browse learning resources.

<details>
<summary><strong>Docker settings</strong></summary>

The [Dockerfile](Dockerfile) builds the React interface with Node and copies it into the Python image. [Compose](compose.yaml) exposes the app on localhost and mounts your knowledge base, data and outputs. LM Studio runs separately on the host. Set `DOCKER_LMSTUDIO_URL` if the container cannot reach the default `http://host.docker.internal:1234/v1`.

Run `docker compose down` to stop the container. The mounted folders stay on your computer.

</details>

## How matching works

A required skill carries twice the weight of an optional one. A match earns full credit, a partial match earns half, and missing or unverified evidence earns zero. The percentage describes **documented coverage of the posting**. It does not predict hiring outcomes.

| Requirement | Candidate evidence | Result |
| --- | --- | --- |
| English B2 | English C1 | Match |
| Docker and Kubernetes | Docker only | Partial |
| Three years of Python | Python listed without a duration | Partial |
| Kubernetes | Planned feature in a repository README | Unverified |

The matcher combines keyword aliases, CEFR comparisons and retrieved passages. Dates like `2022-01 – 2024-01 Python` help establish experience. A repository can document a project without proving personal authorship. Use **Confirm my contribution** to describe your own work. Review dates, claims and metrics before sending any document.

### Where your data goes

- Keep the app on localhost. Firebase authenticates users. PostgreSQL holds the workspace, applications, interview answers, GitHub project records, generated letter data, conversations and agent memory. The server uses a verified Firebase UID digest to scope account access. New accounts use the same workspace across browsers.
- Uploaded files, exported letters and project caches stay under `data/users/<account-key>/`. Chroma keeps per-account search indexes in the `indexes` volume. Anyone with filesystem access to these files can read them.
- The optional legacy owner uses `knowledge_base/`, `data/` and `outputs/`. Only this account uses the machine's optional GitHub token and candidate name.
- These folders are ignored by Git. Deleting a source does not erase copies in prior conversations, saved documents, caches or Git history.
- Job links, GitHub imports and online resource searches contact external services. Browser dictation may send audio to the browser provider.

### Migration and backup

Stop other SQLite writers before upgrading. At startup, Alembic applies the [PostgreSQL migrations](migrations/postgres). The importer checks the old `databases` volume first, then falls back to the host files for each missing database. It reads temporary copies including write-ahead logs. Original browser sessions stay in the owner-only legacy namespace. It skips backup directories.

The import compares stored workspaces and agent messages with the source before committing. A failed import rolls back the transaction. After resolving the problem, start the app again. The `sqlite_imports` table prevents duplicate imports. The original SQLite files stay intact and do not receive later PostgreSQL changes.

Back up the mounted folders and the PostgreSQL database. This example creates a custom-format dump in the ignored `data` directory and works in PowerShell.

```sh
docker compose exec postgres pg_dump -U postgres -Fc -d career -f /tmp/career.dump
docker compose cp postgres:/tmp/career.dump ./data/career.dump
```

Store backups privately. Preserve the `pgdata` and `credentials` volumes together. Avoid `docker compose down -v`, which deletes them. For a restore, use `pg_restore` into a separate empty database first.

## Development

For hot reload, run `npm run dev:all` inside `frontend/` with the Python environment active and port 8000 free. Vite serves [localhost:5173](http://localhost:5173) and proxies API requests to FastAPI.

| Area | Entry points |
| --- | --- |
| React, TypeScript and WebGL | [App](frontend/src/App.jsx) · [Dashboard](frontend/src/Board.tsx) · [Particle scene](frontend/src/Orbit.tsx) |
| FastAPI and PostgreSQL | [Routes](app/server.py) · [ORM models](app/models.py) · [Storage](app/postgres.py) · [SQLite import](app/sqlite_import.py) |
| Local AI and retrieval | [Agent](app/agent.py) · [Tools](app/tools.py) · [LangChain and Chroma](app/rag.py) |
| Candidate evidence | [Matching](app/analysis.py) · [GitHub inspection](app/projects.py) · [Learning plans](app/learning.py) |

### Run the checks

```sh
python -m unittest discover -s tests
python -m evaluations.run
cd frontend
npm run build
npx playwright install chromium
npm test
```

Browser tests use an isolated API on port 8317 with synthetic candidate data and scripted model responses. On Windows they use Microsoft Edge. Run `python -m evaluations.run --live` from the repository root to check a local model against the [three example cases](evaluations/cases.json). These small regression checks cover extraction, retrieval, matching, latency, tool selection and letter warnings.
