import { useState } from "react";
import { useText } from "../i18n";

export function Memory({ state, run, busy, close }) {
  const t = useText();
  const [id, select] = useState("");
  const [note, set] = useState("");
  async function save(flow_id, text) {
    if (await run("memory", { flow_id, text })) {
      select("");
      set("");
    }
  }
  return (
    <section className="memory-box">
      <div className="room-line">
        <h2>{t("Career memory")}</h2>
        <button onClick={close}>{t("Close")}</button>
      </div>
      <p>
        {t(
          "These notes inform future chats. Manage your skills and goals in Profile.",
        )}
      </p>
      {Object.entries(state.memories || {}).map(([key, value]) => (
        <div className="room-line" key={key}>
          <span>{value}</span>
          <button
            onClick={() => {
              select(key);
              set(value);
            }}
          >
            {t("Edit")}
          </button>
          <button disabled={busy} onClick={() => save(key, "")}>
            {t("Delete")}
          </button>
        </div>
      ))}
      <form
        className="room-line"
        onSubmit={(e) => {
          e.preventDefault();
          save(id, note.trim());
        }}
      >
        <input
          aria-label={t("Memory note")}
          placeholder={t("Memory note")}
          value={note}
          maxLength={300}
          onChange={(e) => set(e.target.value)}
        />
        <button disabled={busy || !note.trim()}>
          {t(id ? "Save" : "Remember")}
        </button>
        {id && (
          <button
            type="button"
            onClick={() => {
              select("");
              set("");
            }}
          >
            {t("Cancel")}
          </button>
        )}
      </form>
    </section>
  );
}

export default function Workflow({
  flow: f,
  state,
  run,
  actions,
  busy,
  running,
  cancel,
}) {
  const t = useText();
  const [stopping, stop] = useState(false);
  const role = state.jobs.find((j) => j.id === f.job);
  const active = running === f.id;
  const done = f.step === f.steps.length;
  const data = { flow_id: f.id, step: f.step, thread: state.chat_id };
  const destinations = {
    resume: "/documents",
    letter: "/documents?view=letters",
    questions: "/interview",
    plan: "/learning",
  };
  function apply(key, label) {
    if (f.cancelled || (f.kind === "pipeline" && !f.job)) return null;
    if (f.accepted.includes(key)) return <small>{t("Accepted")}</small>;
    if (f.job !== state.active && role)
      return (
        <button disabled={busy} onClick={() => run("select", { job: f.job })}>
          {t("Select vacancy")} · {role.vacancy.title}
        </button>
      );
    return (
      <button
        disabled={busy}
        onClick={() =>
          run("accept", { ...data, topic: key }, destinations[key])
        }
      >
        {t(label)}
      </button>
    );
  }
  return (
    <section className="work-card">
      <div className="room-line">
        <strong>
          {actions.commands.find((c) => c.id === "flow:" + f.kind)?.title ||
            t("Prepare résumé edits")}
        </strong>
        <small role="status">
          {f.cancelled ? t("Cancelled") : f.step + " / " + f.steps.length}
        </small>
      </div>
      {role &&
        ["fit", "tailor", "package", "prep", "plan", "audit"].includes(
          f.kind,
        ) && (
          <small>
            {role.vacancy.title} · {role.vacancy.company}
          </small>
        )}
      <progress max={f.steps.length} value={f.step} />
      <ol>
        {f.steps.map((step, i) => (
          <li key={i} data-current={active && i === f.step}>
            {i < f.step ? "✓" : active && i === f.step ? "●" : "○"} {t(step)}
            {f.targets?.[i] &&
              " · " +
                state.jobs.find((j) => j.id === f.targets[i])?.vacancy.title}
          </li>
        ))}
      </ol>
      {!done && !f.cancelled && (
        <div className="room-line">
          {!active && (
            <button
              disabled={busy}
              onClick={() =>
                actions.workflow(undefined, undefined, undefined, f)
              }
            >
              {t("Resume workflow")}
            </button>
          )}
          <button
            disabled={active ? stopping : busy}
            onClick={() => {
              if (active) {
                stop(true);
                cancel();
              } else run("cancel_flow", data);
            }}
          >
            {t(stopping && active ? "Stopping after this step" : "Cancel")}
          </button>
        </div>
      )}
      {f.summary.map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      {f.comparison?.map((r, index) => (
        <div className="work-result compared-role" key={r.url}>
          <div className="row spread">
            <a href={r.url} target="_blank" rel="noreferrer">
              {index + 1}. {r.title} · {r.company} ↗
            </a>
            <b>{r.score}%</b>
          </div>
          <small>
            {r.total} {t("requirements")}
            {!!r.gaps.length &&
              " · " + t("Missing evidence") + " · " + r.gaps.join(", ")}
          </small>
        </div>
      ))}
      {done && !f.cancelled && f.winner && !f.job && (
        <div className="save-winner">
          <p>{t("Save the top match to use the drafts below.")}</p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => run("accept", { ...data, topic: "winner" })}
          >
            {t("Save top match")}
          </button>
        </div>
      )}
      {done && role && ["fit", "pipeline"].includes(f.kind) && (
        <button
          disabled={busy}
          onClick={() => run("select", { job: f.job }, "/vacancies")}
        >
          {t("View details")}
        </button>
      )}
      {f.weakest && (
        <button
          disabled={busy}
          onClick={() =>
            run(
              "question",
              { topic: f.weakest, track: "technical", adaptive: true },
              "/interview",
            )
          }
        >
          {t("Practice")} · {f.weakest}
        </button>
      )}
      {f.roles?.map((id) => {
        const j = state.jobs.find((j) => j.id === id);
        return (
          j && (
            <div className="work-result" key={id}>
              <strong>
                {j.vacancy.title} · {j.vacancy.company} · {f.reports[id].score}%
              </strong>
              <p>{f.reports[id].gaps.join(" · ")}</p>
              <button
                disabled={busy}
                onClick={() => run("select", { job: id }, "/vacancies")}
              >
                {t("View details")}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  actions.workflow("package", t("Prepare application"), id)
                }
              >
                {t("Prepare application")}
              </button>
            </div>
          )
        );
      })}
      {done &&
        f.listings?.map((j) => (
          <div className="work-result" key={j.url}>
            <strong>
              {j.title} · {j.company}
            </strong>
            <p>
              {[j.location, ...(j.matches || [])].filter(Boolean).join(" · ")}
            </p>
            <div className="row listing-actions">
              {/^https?:\/\//i.test(j.url) && (
                <a href={j.url} target="_blank" rel="noreferrer">
                  {t("View details")} ↗
                </a>
              )}
              <button
                disabled={
                  busy || state.jobs.some((x) => x.vacancy.url === j.url)
                }
                onClick={() => actions.captureUrl(j.url)}
              >
                {t("Save")}
              </button>
            </div>
          </div>
        ))}
      {f.resume && (
        <details>
          <summary>{t("Review résumé edits")}</summary>
          {f.resume.suggestions.map((s, i) => (
            <p key={i}>
              {s.text}
              <br />
              <small>{s.source}</small>
            </p>
          ))}
          {apply("resume", "Use in editor")}
        </details>
      )}
      {f.letter && (
        <details>
          <summary>{t("Review cover letter")}</summary>
          <p>{f.letter.text}</p>
          {f.letter.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          {apply("letter", "Add draft to documents")}
        </details>
      )}
      {f.questions && (
        <details>
          <summary>{t("Interview questions")}</summary>
          {f.questions.map((q) => (
            <p key={q.question}>{q.question}</p>
          ))}
          {apply("questions", "Start interview")}
        </details>
      )}
      {f.plan && (
        <details open>
          <summary>{t("Learning roadmap")}</summary>
          {f.plan.map((p, i) => (
            <p key={i}>
              {t("Week")} {1 + Math.floor(i / f.pace)} · {p.topic}
            </p>
          ))}
          {apply("plan", "Replace learning plan")}
        </details>
      )}
    </section>
  );
}
