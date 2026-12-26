import { useText, locale, Language } from "./i18n";
import { Link, useLocation } from "react-router-dom";
import { useState, useContext, useEffect } from "react";
import {
  ArrowUpRight,
  Columns3,
  List,
  ChevronLeft,
  Plus,
  Terminal,
  Bookmark,
  Send,
  MessagesSquare,
  Trophy,
  ScanLine,
  GitCompareArrows,
  ChevronRight,
  FileText,
  Layers,
  ChartNoAxesColumn,
  CalendarDays,
  Database,
  CodeXml,
  Container,
  BrainCircuit,
  Atom,
  Braces,
} from "lucide-react";
import { lazy, Suspense } from "react";
const StageChart = lazy(() => import("./StageChart"));
import Orbit from "./Orbit";
import { Hint } from "./Hint";
import { Props, Job, stages, ranked, gaps } from "./model";

const icons = [Bookmark, Send, MessagesSquare, Trophy];
function SkillLinks({ topics }: { topics: string[] }) {
  const t = useText();
  const choices = Array.from(
    new Set([
      ...topics,
      "Python",
      "React",
      "SQL",
      "Docker",
      "Machine Learning",
    ]),
  ).slice(0, 5);
  return (
    <section className="skill-links">
      <h2>{t("Explore skills")}</h2>
      <div className="row">
        {choices.map((topic) => {
          const Icon = /sql|database/i.test(topic)
            ? Database
            : /react/i.test(topic)
              ? Atom
              : /docker/i.test(topic)
                ? Container
                : /machine learning|ai\b/i.test(topic)
                  ? BrainCircuit
                  : /python/i.test(topic)
                    ? Braces
                    : CodeXml;
          return (
            <Link
              key={topic}
              to={"/learning?topic=" + encodeURIComponent(topic)}
            >
              <Icon />
              {topic}
              <ArrowUpRight />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
const today = () => new Date().toLocaleDateString("sv-SE");
function Score({ job }: { job: Job }) {
  const t = useText();

  return (
    <span className="percent">
      {job.report?.items.length ? job.report.score + "%" : "—"}
    </span>
  );
}
function Empty({ add }: { add?: () => void }) {
  const t = useText();

  return (
    <div className="empty">
      <Layers />
      <h3>{t("No vacancies yet")}</h3>
      <p>{t("Save a role to track its progress and check your match.")}</p>
      <Link to="/discover">{t("Find vacancies")} →</Link>
      {add && (
        <button onClick={add}>
          <Plus />
          {t("Add vacancy")}
        </button>
      )}
    </div>
  );
}
export function Dashboard({
  state,
  run,
  add,
  light,
  assistant,
  suggestions,
  briefing,
  chooseProjects,
  status,
}: Props & {
  light: boolean;
  assistant: () => void;
  suggestions?: React.ReactNode;
  briefing?: React.ReactNode;
  chooseProjects?: () => void;
  status?: { lmstudio: boolean };
}) {
  const t = useText();

  const jobs = state.jobs,
    skills = gaps(jobs);
  const lesson = state.learning_plan?.find(
    (item) => (state.practice[item.topic]?.checks?.length ?? 0) < 3,
  );
  const due = jobs.filter(
    (j) => j.reminder && j.reminder <= today() && j.stage !== "Closed",
  );
  const upcoming = jobs
    .flatMap((j) => {
      const date = j.tracking?.interview_date;
      return date && date >= today() && j.stage !== "Closed"
        ? [{ j, date }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  return (
    <>
      <section className="hero">
        <Orbit light={light} />
        <div className="hero-copy">
          <div className="kicker">
            <span className="led" />{" "}
            {state.profile?.name?.trim() || t("PERSONAL WORKSPACE")}{" "}
            {state.profile?.role && (
              <>
                <i>/</i>
                {state.profile.role}
              </>
            )}
          </div>
          <h1>
            {t("Career dashboard")}
            <span className="cursor">_</span>
          </h1>
          <p>
            {t(
              "Track applications, check your fit, and prepare for interviews.",
            )}
          </p>
          <div className="row">
            <button className="primary" onClick={add}>
              <Plus /> {t("Add vacancy")}
            </button>
            <button onClick={assistant}>
              <Terminal /> {t("Ask Copilot")}
            </button>
            {chooseProjects && !state.projects.length && (
              <button onClick={chooseProjects}>
                <Layers /> {t("Choose GitHub projects")}
              </button>
            )}
          </div>
        </div>
      </section>
      <div className="stats">
        {stages.slice(0, 4).map((stage, i) => {
          const Icon = icons[i];
          const count = jobs.filter((j) => j.stage === stage).length;
          return (
            <Link to="/applications" key={stage}>
              <div>
                <Icon />
                {t(["Saved roles", "Applied", "Interviews", "Offers"][i])}
              </div>
              <strong>{String(count).padStart(2, "0")}</strong>
              <span className="stage-meter" aria-hidden="true">
                <i
                  style={{
                    width: (100 * count) / Math.max(1, jobs.length) + "%",
                  }}
                />
              </span>
              <ArrowUpRight />
            </Link>
          );
        })}
      </div>
      {briefing}
      {(lesson || due.length > 0 || upcoming.length > 0) && (
        <section className="next-agenda">
          <h2>{t("Up next")}</h2>
          {lesson && (
            <Link
              className="row actions"
              to={"/learning?station=" + encodeURIComponent(lesson.topic)}
            >
              {t("Learning plan")} · {lesson.topic}{" "}
              <small>
                {state.practice[lesson.topic]?.checks?.length ?? 0}/3
              </small>
              <ChevronRight />
            </Link>
          )}
          {due.map((j) => (
            <button
              key={j.id}
              className="reminder"
              onClick={() => run("select", { job: j.id }, "/applications")}
            >
              <CalendarDays /> {t("Follow up ·")} {j.vacancy.title} ·{" "}
              {j.reminder}
            </button>
          ))}
          {upcoming.length > 0 && (
            <section className="panel agenda">
              <h2>
                <CalendarDays />
                {t("Upcoming interviews")}
              </h2>
              {upcoming.map(({ j, date }) => (
                <button
                  key={j.id}
                  className="jobrow"
                  onClick={() => run("select", { job: j.id }, "/applications")}
                >
                  <div>
                    <b>{j.vacancy.title}</b>
                    <small>{j.vacancy.company}</small>
                  </div>
                  <time dateTime={date}>{date}</time>
                  <ChevronRight />
                </button>
              ))}
            </section>
          )}
        </section>
      )}
      {suggestions}
      <div className="grid overview">
        <section className="panel">
          <div className="row spread">
            <h2>
              <Layers />
              {t("Recent applications")}
            </h2>
            <Link to="/applications">
              {t("View all")} <ArrowUpRight />
            </Link>
          </div>
          {!jobs.length ? (
            <Empty add={add} />
          ) : (
            jobs
              .slice(-5)
              .reverse()
              .map((j) => (
                <button
                  key={j.id}
                  className="jobrow"
                  onClick={() => run("select", { job: j.id }, "/vacancies")}
                >
                  <div>
                    <b>{j.vacancy.title}</b>
                    <small>{j.vacancy.company || j.created}</small>
                  </div>
                  <small>{t(j.stage)}</small>
                  <Score job={j} />
                  <ChevronRight />
                </button>
              ))
          )}
        </section>
        <section className="panel">
          <div className="row spread">
            <h2>
              <ChartNoAxesColumn />
              {t("Skill gaps")}
            </h2>
            <Link to="/learning">
              {t("Learning")} <ArrowUpRight />
            </Link>
          </div>
          {skills.length ? (
            <>
              {skills.slice(0, 5).map(([name, count]) => (
                <div className="gapline" key={name}>
                  <div className="row spread">
                    {name}
                    <small>
                      {count} {t("roles")}
                    </small>
                  </div>
                  <progress max={ranked(jobs).length} value={count} />
                </div>
              ))}
            </>
          ) : (
            <div className="empty">
              <ScanLine />
              <h3>
                {ranked(jobs).length
                  ? t("No recorded gaps")
                  : t("Waiting for a match check")}
              </h3>
              <p>
                {t(
                  "Missing and partial skills across checked roles appear here.",
                )}
              </p>
              {jobs.length > 0 && (
                <Link to="/vacancies">
                  {t("Check a role")} <ArrowUpRight />
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
      <SkillLinks
        topics={[
          ...skills.map(([name]) => name),
          ...state.projects.flatMap((p) => Object.keys(p.languages || {})),
        ]}
      />
      <footer className="row spread mono">
        <span>{t("CC / WORKSPACE")}</span>
        <span>
          {status?.lmstudio ? t("LM STUDIO CONNECTED") : t("LOCAL MODE")}
        </span>
      </footer>
    </>
  );
}
export function Vacancies({
  state,
  job,
  run,
  match,
}: Props & { match: () => void }) {
  const t = useText();

  const sorted = ranked(state.jobs);
  const [query, search] = useState("");
  const [browse, setBrowse] = useState(false);
  useEffect(() => setBrowse(false), [job?.id]);
  const matches = [
    ...sorted,
    ...state.jobs.filter((j) => !j.report?.items.length),
  ].filter((j) =>
    [
      j.vacancy.title,
      j.vacancy.company,
      ...(j.vacancy.requirements ?? []).map((r) => r.skill),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="row spread">
        <h1>{t("Vacancies")}</h1>
        <Link to="/discover">{t("Discover")} ↗</Link>
      </div>
      {(state.loaded || 0) > 1 && (
        <div className="row actions">
          <strong>
            ✓ {state.loaded} {t("Vacancies")}
          </strong>
          {state.jobs.slice(-state.loaded!).map((j) => (
            <button key={j.id} onClick={() => run("select", { job: j.id })}>
              {j.vacancy.title}
            </button>
          ))}
        </div>
      )}
      {!job ? (
        <Empty />
      ) : (
        <div className="grid vacancy-work" data-browse={browse}>
          <aside className="role-list">
            <div className="row spread">
              <h2>{t("Saved roles")}</h2>
              <small>
                {matches.length} / {state.jobs.length}
              </small>
            </div>
            <input
              type="search"
              aria-label={t("Search saved roles")}
              placeholder={t("Search saved roles")}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {!matches.length && <p>{t("No results")}</p>}
            {matches.map((j) => (
              <button
                key={j.id}
                aria-pressed={j.id === job.id}
                onClick={async () => {
                  if (j.id === job.id || (await run("select", { job: j.id })))
                    setBrowse(false);
                }}
              >
                <span>
                  <b>{j.vacancy.title}</b>
                  <small>
                    {[j.vacancy.company, t(j.stage)]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <Score job={j} />
              </button>
            ))}
          </aside>
          <div className="role-detail">
            <button className="browse-roles" onClick={() => setBrowse(true)}>
              <ChevronLeft />
              {t("Saved roles")}
            </button>
            <section className="panel" key={job.id}>
              <div className="row spread">
                <h2>{job.vacancy.title}</h2>
                <Score job={job} />
              </div>
              <p>
                {job.vacancy.company && job.vacancy.company + " · "}
                {job.vacancy.extraction} · {job.vacancy.requirements.length}{" "}
                {t("requirements")}
              </p>
              <details>
                <summary>{t("Original description")}</summary>
                <pre>{job.vacancy.text}</pre>
                {job.vacancy.url && (
                  <a href={job.vacancy.url} target="_blank" rel="noreferrer">
                    {t("Open source")}
                  </a>
                )}
              </details>
              <div className="row actions">
                <button className="primary" onClick={match}>
                  <ScanLine />
                  {job.report ? t("Recheck") : t("Check match")}
                </button>
                <Link to="/documents">
                  <FileText />
                  {t("Documents")}
                </Link>
                <Hint path="/vacancies" step={2} />
                <Link to="/interview">{t("Mock interview")}</Link>
                <Link to="/learning">{t("Learning plan")}</Link>
              </div>
              {!job.vacancy.requirements.length && (
                <p>
                  {t(
                    "No requirements extracted. Check LM Studio and try loading the full description.",
                  )}
                </p>
              )}
              {(job.report?.items || job.vacancy.requirements).map((i) => (
                <details key={i.skill}>
                  <summary>
                    <span className={i.verdict}>{t(i.verdict || i.kind)}</span>{" "}
                    {i.skill}
                  </summary>
                  <p>
                    {t(i.kind)} · {i.reason}
                  </p>
                  {i.evidence}
                  <small>{i.source}</small>
                </details>
              ))}
            </section>
            <section className="panel">
              <h2>
                <GitCompareArrows id="compare" />
                {t("Compare fit")}
              </h2>
              <p>
                {t(
                  "Ranked by match score. Required skills carry twice the weight of optional skills.",
                )}
              </p>
              {!sorted.length && (
                <p>{t("Check a vacancy to start your comparison.")}</p>
              )}
              {sorted.map((j, i) => (
                <button
                  className="jobrow"
                  key={j.id}
                  onClick={() => run("select", { job: j.id })}
                >
                  <small>#{i + 1}</small>
                  <div>
                    <b>{j.vacancy.title}</b>
                    <small>
                      {t("Required gaps ·")}{" "}
                      {j
                        .report!.items.filter(
                          (r) => r.kind === "must" && r.verdict !== "match",
                        )
                        .map((r) => r.skill)
                        .join(", ") || t("None")}
                    </small>
                  </div>
                  <Score job={j} />
                </button>
              ))}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
function Notes({ job, run }: Props & { job: Job }) {
  const t = useText();

  const [text, set] = useState(job.notes);
  const original = job.tracking ?? {
    contact: "",
    priority: "Normal",
    next_step: "",
    interview_date: null,
  };
  const [tracking, edit] = useState(original);
  const changed = (Object.keys(original) as (keyof typeof original)[]).some(
    (key) => original[key] !== tracking[key],
  );
  return (
    <div className="panel">
      <h2>{job.vacancy.title}</h2>
      <div className="row">
        {(["applied", "reminder"] as const).map((key) => (
          <label key={key}>
            {key === "applied"
              ? t("Application date")
              : t("Follow-up reminder")}
            <input
              type="date"
              value={job[key]}
              onChange={(e) => run("update", { [key]: e.target.value || null })}
            />
          </label>
        ))}
      </div>
      <div className="tracking">
        <label>
          {t("Priority")}
          <select
            value={tracking.priority}
            onChange={(e) => edit({ ...tracking, priority: e.target.value })}
          >
            {["High", "Normal", "Low"].map((s) => (
              <option key={s} value={s}>
                {t(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Interview date")}
          <input
            type="date"
            value={tracking.interview_date || ""}
            onChange={(e) =>
              edit({ ...tracking, interview_date: e.target.value || null })
            }
          />
        </label>
      </div>
      <label>
        {t("Recruiter contact")}
        <input
          maxLength={250}
          value={tracking.contact}
          onChange={(e) => edit({ ...tracking, contact: e.target.value })}
        />
      </label>
      <label>
        {t("Next action")}
        <input
          maxLength={500}
          value={tracking.next_step}
          onChange={(e) => edit({ ...tracking, next_step: e.target.value })}
        />
      </label>
      <label>
        {t("Notes")}
        <textarea value={text} onChange={(e) => set(e.target.value)} />
      </label>
      <button
        disabled={text === job.notes && !changed}
        onClick={() => run("update", { text, tracking, job: job.id })}
      >
        {t("Save notes")}
      </button>
      <h3>{t("Stage history")}</h3>
      {job.timeline
        ?.slice()
        .reverse()
        .map((event, i) => (
          <p className="event" key={i}>
            {t(event.previous)} → {t(event.stage)}{" "}
            <small>{new Date(event.at).toLocaleString()}</small>
          </p>
        ))}
      <small>
        {t("Saved")} · {job.created}
      </small>
    </div>
  );
}
export function Applications(props: Props) {
  const t = useText();

  const { state, job, run } = props;
  const [query, search] = useState("");
  const [view, setView] = useState("Board");
  const [target, drag] = useState("");
  const searchParams = useLocation().search;
  const [filter, select] = useState(
    new URLSearchParams(searchParams).get("filter") || "",
  );
  const visible = state.jobs.filter(
    (j) =>
      [
        j.vacancy.title,
        j.vacancy.company,
        j.tracking?.contact,
        j.tracking?.next_step,
        j.notes,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (!filter ||
        (filter === "Today" && j.applied === today()) ||
        (filter === "High" && j.tracking?.priority === "High") ||
        (filter === "Due" &&
          j.stage !== "Closed" &&
          j.reminder &&
          j.reminder <= today()) ||
        (filter === "Upcoming" &&
          j.stage !== "Closed" &&
          j.tracking?.interview_date &&
          j.tracking.interview_date >= today())),
  );
  const data = stages.map((stage) => ({
    stage,
    count: visible.filter((j) => j.stage === stage).length,
  }));
  return (
    <>
      <div className="row spread tracker-top">
        <h1>{t("Applications")}</h1>
        {job && (
          <div className="switcher">
            {["Board", "Table", "Calendar"].map((label, i) => {
              const Icon = [Columns3, List, CalendarDays][i];
              return (
                <button
                  key={label}
                  aria-pressed={view === label}
                  onClick={() => setView(label)}
                >
                  <Icon />
                  {t(label)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {job ? (
        <>
          <div className="row actions tracker-filters">
            <input
              placeholder={t("Search applications")}
              aria-label={t("Search applications")}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {[
              ["", "All"],
              ["High", "High priority"],
              ["Due", "Follow-ups due"],
              ["Today", "Applied today"],
              ["Upcoming", "Upcoming interviews"],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={key === filter}
                onClick={() => select(key)}
              >
                {t(label)}
              </button>
            ))}
            <small>
              {visible.length} / {state.jobs.length}
            </small>
          </div>
          {!visible.length ? (
            <p role="status">{t("No results")}</p>
          ) : view === "Calendar" ? (
            <Schedule jobs={visible} run={run} />
          ) : (
            <div
              className={view === "Board" ? "kanban" : "tracker-table"}
              onDragEnd={() => drag("")}
            >
              {stages.map((stage) => (
                <section
                  className="lane"
                  data-target={target === stage}
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    drag(stage);
                  }}
                  onDrop={(e) => {
                    drag("");
                    const id = e.dataTransfer.getData("text");
                    if (id) run("update", { job: id, stage });
                  }}
                >
                  <h3>
                    {t(stage)}{" "}
                    <small>{data.find((d) => d.stage === stage)?.count}</small>
                  </h3>
                  {!visible.some((j) => j.stage === stage) && (
                    <div className="drop-here">{t("Drop here")}</div>
                  )}
                  {visible
                    .filter((j) => j.stage === stage)
                    .map((j) => (
                      <article
                        className={job.id === j.id ? "selected" : ""}
                        key={j.id}
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text", j.id)
                        }
                      >
                        <button onClick={() => openTracking(run, j.id)}>
                          {j.vacancy.title}
                        </button>
                        <small>
                          {j.vacancy.company} <Score job={j} />
                        </small>
                        <div className="tracking-tags">
                          {j.tracking?.priority === "High" && (
                            <small className="priority">
                              ↑ {t("High priority")}
                            </small>
                          )}

                          {j.tracking?.interview_date && (
                            <Deadline
                              label="Interview"
                              date={j.tracking.interview_date}
                              active={stage !== "Closed"}
                            />
                          )}
                          {j.reminder && (
                            <Deadline
                              label="Follow-up reminder"
                              date={j.reminder}
                              active={stage !== "Closed"}
                            />
                          )}
                        </div>
                        <div>
                          {j.tracking?.next_step && (
                            <p>{j.tracking.next_step}</p>
                          )}
                        </div>
                        <select
                          aria-label={t("Stage for") + " " + j.vacancy.title}
                          value={stage}
                          onChange={(e) =>
                            run("update", { job: j.id, stage: e.target.value })
                          }
                        >
                          {stages.map((s) => (
                            <option key={s} value={s}>
                              {t(s)}
                            </option>
                          ))}
                        </select>
                      </article>
                    ))}
                </section>
              ))}
            </div>
          )}
          <div className="grid" id="tracking-detail" tabIndex={-1}>
            <Notes {...props} job={job} key={job.id} />
            <div className="panel">
              <h2>{t("Stage distribution")}</h2>
              <Suspense fallback={<p>{t("Loading chart…")}</p>}>
                <StageChart
                  data={data.map((d) => ({ ...d, stage: t(d.stage) }))}
                />
              </Suspense>
            </div>
          </div>
        </>
      ) : (
        <Empty />
      )}
    </>
  );
}
function Deadline({
  label,
  date,
  active,
}: {
  label: string;
  date: string;
  active: boolean;
}) {
  const t = useText();
  const language = locale(useContext(Language));
  const days = (Date.parse(date) - Date.parse(today())) / 86400000;
  return (
    <small
      className={
        active && days < 0 && label === "Follow-up reminder" ? "late" : ""
      }
    >
      {t(label)} · <time dateTime={date}>{date}</time>
      {active && (
        <strong>
          {days < 0 && label === "Follow-up reminder"
            ? t("Overdue") + " · "
            : ""}
          {new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
            days,
            "day",
          )}
        </strong>
      )}
    </small>
  );
}

async function openTracking(run: Props["run"], id: string) {
  if (await run("select", { job: id }))
    document.getElementById("tracking-detail")?.focus();
}

function Schedule({ jobs, run }: { jobs: Job[]; run: Props["run"] }) {
  const t = useText(),
    language = locale(useContext(Language));
  const [month, set] = useState(() => new Date());
  const year = month.getFullYear(),
    m = month.getMonth();
  const start = (new Date(year, m, 1).getDay() + 6) % 7;
  const length = new Date(year, m + 1, 0).getDate();
  const events = jobs
    .filter((j) => j.stage !== "Closed")
    .flatMap((j) => [
      { job: j, label: "Interview", date: j.tracking?.interview_date },
      { job: j, label: "Follow-up reminder", date: j.reminder },
    ])
    .filter((event) =>
      event.date?.startsWith(
        new Date(year, m, 1).toLocaleDateString("sv-SE").slice(0, 7),
      ),
    );
  return (
    <section className="schedule">
      <div className="row spread">
        <h2>
          {month.toLocaleDateString(language, {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <div className="row">
          <button
            aria-label={t("Previous month")}
            onClick={() => set(new Date(year, m - 1, 1))}
          >
            <ChevronLeft />
          </button>
          <button onClick={() => set(new Date())}>{t("Today")}</button>
          <button
            aria-label={t("Next month")}
            onClick={() => set(new Date(year, m + 1, 1))}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      {!events.length && <p>{t("No interviews or reminders this month.")}</p>}
      <div className="month-grid">
        {Array.from({ length: 7 }, (_, i) => (
          <small key={i}>
            {new Date(2024, 0, i + 1).toLocaleDateString(language, {
              weekday: "short",
            })}
          </small>
        ))}
        {Array.from({ length }, (_, i) => {
          const date = new Date(year, m, i + 1).toLocaleDateString("sv-SE");
          const items = events.filter((e) => e.date === date);
          return (
            <div
              key={date}
              style={i === 0 ? { gridColumnStart: start + 1 } : undefined}
              aria-current={date === today() ? "date" : undefined}
            >
              <time dateTime={date}>{i + 1}</time>
              {items.map(({ job, label }) => (
                <button
                  key={job.id + label}
                  onClick={() => openTracking(run, job.id)}
                >
                  <small>{t(label)}</small>
                  {job.vacancy.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
