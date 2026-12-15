import { useText } from "./i18n";
import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { Mic, Volume2, Trash2, Upload, ArrowUpRight } from "lucide-react";
import Markdown from "./components/Markdown";
import * as api from "./api";
import { Props, Job, Workspace } from "./model";

import { Export, Preview } from "./Export";
function Resume({ job, run }: { job: Job; run: Props["run"] }) {
  const t = useText();

  const suggestions = job.suggestions || [];
  const portfolio = suggestions
    .map((s, i) => ({ ...s, i }))
    .filter((s) => s.project);
  function defaults() {
    let count = 0;
    return Object.fromEntries(
      suggestions.flatMap((s, i) =>
        s.project &&
        (job.draft_saved && job.resume
          ? job.resume.includes(s.source)
          : ++count <= 3)
          ? [[i, "Accept"]]
          : [],
      ),
    );
  }
  function compose(next: Record<number, string>) {
    let doc = job.original || "";
    const extra = new Set<string>(),
      projects: string[] = [];
    suggestions.forEach((s, k) => {
      if (next[k] !== "Accept") return;
      if (s.project) {
        if (!doc.includes(s.source)) projects.push(s.text);
        return;
      }
      if (s.original)
        doc = doc
          .split("\n")
          .map((line) => (line === s.original ? s.text : line))
          .join("\n");
      else if (!doc.includes(s.text)) extra.add(s.text);
    });
    const sections = [...extra];
    if (projects.length) sections.push("## GitHub projects", ...projects);
    const split = doc.search(
      /^## (?:soft skills|languages|interests|references)\b/im,
    );
    const at = split < 0 ? doc.length : split;
    return [doc.slice(0, at), ...sections, doc.slice(at)]
      .filter(Boolean)
      .map((x) => x.trim())
      .join("\n\n");
  }
  const [choices, choose] = useState<Record<number, string>>(defaults);
  const [text, set] = useState(() =>
    job.resume && (job.draft_saved !== false || !suggestions.length)
      ? job.resume
      : compose(choices),
  );
  function apply(i: number, value: string) {
    const next = { ...choices, [i]: value };
    choose(next);
    const item = suggestions[i];
    if (item.project) {
      set((previous) => {
        const header = "## GitHub projects";
        if (value === "Reject") {
          const cleaned = previous
            .replace(item.text, "")
            .replace(/\n{3,}/g, "\n\n");
          return cleaned
            .replace(/^## GitHub projects\s*(?=^## |(?![\s\S]))/m, "")
            .trim();
        }
        if (previous.includes(item.source)) return previous;
        if (previous.includes(header))
          return previous.replace(header, () => header + "\n\n" + item.text);
        return previous.trimEnd() + "\n\n" + header + "\n\n" + item.text;
      });
    } else set(compose(next));
  }
  return (
    <>
      <div className="row actions">
        <button className="primary" onClick={() => run("tailor")}>
          {t("Tailor résumé")}
        </button>
        <button
          disabled={!text.trim() || (text === job.resume && !job.stale)}
          onClick={() => run("resume", { text })}
        >
          {text && job.resume === text && !job.stale
            ? t("Saved")
            : t("Save version")}
        </button>
        {text && <Export text={text} name="Resume" />}
      </div>
      {portfolio.length > 0 && (
        <section className="panel picks">
          <h2>
            {t("GitHub projects")}{" "}
            <small>
              {portfolio.filter((s) => choices[s.i] === "Accept").length}/
              {portfolio.length}
            </small>
          </h2>
          <div className="repo-picker">
            {portfolio.map((s) => (
              <label key={s.source} className="check" title={s.evidence}>
                <input
                  type="checkbox"
                  disabled={!!job.original?.includes(s.source)}
                  checked={
                    !!job.original?.includes(s.source) ||
                    choices[s.i] === "Accept"
                  }
                  onChange={(e) =>
                    apply(s.i, e.target.checked ? "Accept" : "Reject")
                  }
                />
                {s.skill}
              </label>
            ))}
          </div>
        </section>
      )}
      {text && <Preview text={text} />}
      {job.stale && (
        <p className="missing">
          {t("Evidence changed. Review your saved résumé before exporting.")}
        </p>
      )}
      {job.suggestions && (
        <>
          <p>
            {t(
              "Review each suggestion before editing the final version. Changing a decision rebuilds the draft from your original. Without a model, exact quotes are offered.",
            )}
          </p>
          {job.suggestions.map(
            (s, i) =>
              !s.project && (
                <section key={i} className="panel suggestion">
                  <h3>{s.skill}</h3>
                  <div className="grid equal">
                    <div>
                      <small>{t("ORIGINAL")}</small>
                      {s.original || t("Supporting evidence")}
                    </div>
                    <div>
                      <small>{t("SUGGESTION")}</small>
                      {s.text}
                    </div>
                  </div>
                  <p>
                    {s.source} · {s.evidence}
                  </p>
                  <div className="row">
                    {["Accept", "Reject"].map((v) => (
                      <button
                        className={choices[i] === v ? "primary" : ""}
                        key={v}
                        onClick={() => apply(i, v)}
                      >
                        {t(v)}
                      </button>
                    ))}
                  </div>
                </section>
              ),
          )}
        </>
      )}
      {(job.suggestions || job.resume) && (
        <label>
          {t("Final version")}
          <textarea
            rows={18}
            value={text}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
    </>
  );
}
function Letter({
  entry,
  run,
}: {
  entry: Workspace["letters"][number];
  run: Props["run"];
}) {
  const t = useText();

  const [text, set] = useState(entry.text);
  return (
    <section className="panel">
      <h3>
        {entry.stale
          ? t("Evidence changed · review again")
          : entry.filename
            ? t("Saved letter")
            : t("Review required")}
      </h3>
      {entry.warnings.map((w, i) => (
        <p className="missing" key={i}>
          {w}
        </p>
      ))}
      {entry.warnings.length > 0 && (
        <details>
          <summary>{t("Review flagged wording")}</summary>
          {text.split(/(?<=[.!?])\s+|\n/).map((sentence, i) => {
            const flags = entry.warnings.some((w) =>
              w
                .split(/\s+/)
                .some(
                  (t) =>
                    t.length >= 4 &&
                    sentence.toLowerCase().includes(t.toLowerCase()) &&
                    ![
                      "that",
                      "your",
                      "with",
                      "which",
                      "skill",
                      "experience",
                    ].includes(t.toLowerCase()),
                ),
            );
            return <p key={i}>{flags ? <mark>{sentence}</mark> : sentence}</p>;
          })}
        </details>
      )}
      <textarea rows={10} value={text} onChange={(e) => set(e.target.value)} />
      <div className="row">
        <button onClick={() => run("review", { text })}>
          {t("Check and save")}
        </button>
        {entry.filename && !entry.stale && text === entry.text && (
          <Export text={text} name="Cover letter" />
        )}
      </div>
    </section>
  );
}
export function Documents({ job, state, run, add }: Props) {
  const t = useText();

  return (
    <>
      <h1>{t("Documents")}</h1>
      {!job ? (
        <button onClick={add}>{t("Add a vacancy first")}</button>
      ) : (
        <>
          <p>
            {t("Based on your")}{" "}
            <Link to="/library">{t("candidate files")}</Link>{" "}
            {t("and the active role. Check every claim before sharing.")}
          </p>
          <h2>{t("Résumé")}</h2>
          <Resume key={job.id + job.draft_id} job={job} run={run} />
          <h2>{t("Cover letters")}</h2>
          <button className="primary actions" onClick={() => run("letter")}>
            {t("Generate letter")}
          </button>
          {state.letters
            .map(
              (entry, i) =>
                entry.job === job.id && (
                  <Letter key={i} entry={entry} run={run} />
                ),
            )
            .reverse()}
        </>
      )}
    </>
  );
}

function Confirm({ topic, run }: { topic: string; run: Props["run"] }) {
  const t = useText();

  const [text, set] = useState("");
  return (
    <details>
      <summary>{t("Confirm my contribution")}</summary>
      <p>
        {t(
          "Describe only work you performed. Saving adds your statement to candidate evidence and resets match scores.",
        )}
      </p>
      <textarea
        placeholder={t("What did you build, and how did you test it?")}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      <button
        disabled={!text.trim()}
        onClick={async () => {
          if (await run("confirm", { topic, text })) set("");
        }}
      >
        {t("Save evidence")}
      </button>
    </details>
  );
}

function Task({
  item,
  state,
  run,
}: {
  item: NonNullable<Workspace["learning_plan"]>[number];
  state: Workspace;
  run: Props["run"];
}) {
  const t = useText();

  const topic = item.topic,
    p = state.practice[topic],
    checks = p?.checks || [];
  const [text, set] = useState(p?.solution || "");
  return (
    <section className="panel task">
      <h2>
        {topic} <small>{checks.length}/3</small>
      </h2>
      <p>{item.reasons.join(" · ")}</p>
      <progress value={checks.length} max={3} />
      {item.assignment && <h3>{item.assignment}</h3>}
      {item.resources.map((r) => (
        <a
          className="resource"
          key={r.url}
          href={r.url}
          target="_blank"
          rel="noreferrer"
        >
          {r.title}
          <ArrowUpRight />
        </a>
      ))}
      {[
        "Study a resource",
        "Build a working " + topic + " example",
        "Test a failure case",
      ].map((task) => (
        <label className="check" key={task}>
          <input
            type="checkbox"
            checked={checks.includes(task)}
            onChange={(e) =>
              run("task", {
                topic,
                checks: e.target.checked
                  ? [...checks, task]
                  : checks.filter((t) => t !== task),
              })
            }
          />
          {task.startsWith("Build a working ")
            ? t("Build a working") + " " + topic
            : t(task)}
        </label>
      ))}
      <textarea
        placeholder={t("Paste your solution and test results for feedback")}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      <div className="row">
        <button
          disabled={!text}
          onClick={() => run("evaluate", { topic, text })}
        >
          {t("Evaluate solution")}
        </button>
        <button
          onClick={() =>
            run(
              "question",
              {
                topic,
                text:
                  "How did you implement your " +
                  topic +
                  " example? Explain a trade-off, failure case and test outcome.",
              },
              "/interview",
            )
          }
        >
          {t("Follow-up interview")}
        </button>
      </div>
      {p?.feedback && (
        <>
          <Markdown>{p.feedback}</Markdown>
          <Confirm topic={topic} run={run} />
        </>
      )}
    </section>
  );
}
export function Learning({ run, state }: Props) {
  const t = useText();

  const [topic, set] = useState("");
  return (
    <>
      <h1>{t("Learning roadmap")}</h1>
      <p>
        {t(
          "Build a plan from skill gaps and weak interview answers, or choose a topic.",
        )}
      </p>
      <form
        className="row actions"
        onSubmit={(e) => {
          e.preventDefault();
          run("plan", { topic });
        }}
      >
        <input
          placeholder={t("Optional topic")}
          value={topic}
          onChange={(e) => set(e.target.value)}
        />
        <button className="primary">{t("Build plan")}</button>
      </form>
      <div className="grid equal">
        {state.learning_plan?.map((item) => (
          <Task key={item.topic} item={item} state={state} run={run} />
        ))}
      </div>
    </>
  );
}

export function Interview({ state, run }: Props) {
  const t = useText();

  const [topic, setTopic] = useState(""),
    [answer, set] = useState(""),
    [voice, msg] = useState("");
  const q = state.interview.current_question;
  const mic = useRef<any>(null);
  useEffect(() => {
    set("");
    listen(false);
    msg("");
    return () => {
      const old = mic.current;
      mic.current = null;
      old?.abort();
      window.speechSynthesis?.cancel();
    };
  }, [q]);
  const Speech =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  const [listening, listen] = useState(false);
  function record() {
    if (mic.current) {
      mic.current.finishUtterance();
      return;
    }
    const r = new Speech();
    mic.current = r;
    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = true;
    const prefix = answer.trimEnd();
    let timer: ReturnType<typeof setTimeout>;
    function finish(error = "") {
      clearTimeout(timer);
      if (mic.current !== r) return;
      mic.current = null;
      listen(false);
      msg(error);
    }
    let stopping = false;
    function stop() {
      if (mic.current === r && !stopping) {
        stopping = true;
        clearTimeout(timer);
        timer = setTimeout(() => finish(), 1500);
        r.stop();
      }
    }
    r.onresult = (event: any) => {
      if (mic.current !== r) return;
      // Each event contains the entire current utterance, including revised interim words.
      const segments = Array.from(event.results, (result: any) =>
        result[0].transcript.trim(),
      );
      set([prefix, ...segments].filter(Boolean).join(" "));
      if (stopping) return;
      clearTimeout(timer);
      if (event.results[event.results.length - 1]?.isFinal) stop();
      else timer = setTimeout(stop, 1500);
    };
    r.finishUtterance = stop;
    r.onspeechend = stop;
    r.onerror = (e: any) =>
      finish(
        e.error === "aborted" ? "" : "Microphone unavailable · " + e.error,
      );
    r.onend = () => finish();
    listen(true);
    msg("");
    try {
      r.start();
    } catch {
      finish(t("Microphone unavailable"));
    }
  }
  return (
    <>
      <h1>{t("Mock interview")}</h1>
      <div className="grid">
        <section className="panel">
          <div className="row">
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t("Topic or automatic")}
            />
            <button
              className="primary"
              onClick={() => run("question", { topic })}
            >
              {q ? t("Skip question") : t("Start interview")}
            </button>
          </div>
          {q && (
            <>
              <h2>{q}</h2>
              <div className="row">
                {window.speechSynthesis && (
                  <button
                    onClick={() => {
                      const u = new SpeechSynthesisUtterance(q);
                      u.lang = "en-US";
                      speechSynthesis.speak(u);
                    }}
                  >
                    <Volume2 />
                    {t("Read aloud")}
                  </button>
                )}
                {Speech && (
                  <button onClick={record}>
                    <Mic />
                    {listening ? t("Stop dictation") : t("Dictate")}
                  </button>
                )}
              </div>
              <p>
                {Speech
                  ? t(
                      "Browser dictation may send audio to your browser provider.",
                    )
                  : t("Dictation is unavailable in this browser.")}{" "}
                {listening ? t("Listening…") : voice}
              </p>
              <textarea
                rows={7}
                placeholder={t("Your answer")}
                readOnly={listening}
                value={answer}
                onChange={(e) => set(e.target.value)}
              />
              <button
                disabled={listening || !answer.trim()}
                onClick={() => run("answer", { text: answer })}
              >
                {t("Score answer")}
              </button>
            </>
          )}
        </section>
        <section className="panel">
          <h2>{t("Interview history")}</h2>
          {!state.history.length && (
            <p>{t("Scored answers and feedback will appear here.")}</p>
          )}
          {state.history
            .map((h, i) => (
              <details key={i} open={i === state.history.length - 1}>
                <summary>
                  {h.score}/10 · {h.question}
                </summary>
                <small>
                  {state.jobs.find((j) => j.id === h.job)?.vacancy.title}
                </small>
                <p>{h.answer}</p>
                <Markdown>{h.feedback}</Markdown>
              </details>
            ))
            .reverse()}
        </section>
      </div>
    </>
  );
}

type LibraryProps = Props & {
  kb?: { files: Record<string, { name: string }[]> };
  refresh: (fn: () => Promise<unknown>) => void;
  perform: (fn: () => Promise<void>) => void;
};
export function Library({ state, run, kb, refresh, perform }: LibraryProps) {
  const t = useText();

  const [user, set] = useState(""),
    [repos, list] = useState<string[]>(),
    [selected, pick] = useState<string[]>([]);
  return (
    <>
      <h1>{t("Library")}</h1>
      <div className="grid equal">
        <section className="panel">
          <h2>{t("Knowledge base")}</h2>
          {Object.entries(kb?.files || {}).map(([folder, files]) => (
            <div key={folder}>
              <h3>{t(folder)}</h3>
              {files.map((f) => (
                <div key={f.name} className="row spread">
                  {f.name}
                  <button
                    className="icon"
                    aria-label={t("Delete") + " " + f.name}
                    onClick={() => {
                      if (
                        confirm(
                          t("Delete") +
                            " " +
                            f.name +
                            " " +
                            t("from the knowledge base?"),
                        )
                      )
                        refresh(() => api.deleteKbFile(folder, f.name));
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <label className="upload">
                <Upload /> {t("Add file")}
                <input
                  type="file"
                  accept=".md,.txt,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) refresh(() => api.uploadKbFile(folder, file));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          ))}
          <button onClick={() => refresh(api.reindexKb)}>
            {t("Rebuild index")}
          </button>
        </section>
        <section className="panel">
          <h2>{t("GitHub projects")}</h2>
          <p>
            {t(
              "Inspect public repositories. Sync replaces the previous import. Confirm personal contributions separately.",
            )}
          </p>
          <div className="row">
            <input
              placeholder={t("GitHub username")}
              value={user}
              onChange={(e) => {
                set(e.target.value);
                list(undefined);
                pick([]);
              }}
            />
            <button
              onClick={() =>
                perform(async () => {
                  const data = await api.projects(user);
                  set(data.user);
                  list(data.repos);
                  pick([]);
                })
              }
            >
              {t("Find repos")}
            </button>
          </div>
          {repos && (
            <>
              <p>
                {t("Select up to 15 projects ·")} {repos.length}{" "}
                {t("available")}
              </p>
              {repos.map((name) => (
                <label className="check" key={name}>
                  <input
                    type="checkbox"
                    checked={selected.includes(name)}
                    disabled={!selected.includes(name) && selected.length >= 15}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...selected, name]
                          : selected.filter((n) => n !== name),
                      )
                    }
                  />
                  {name}
                </label>
              ))}
              <button
                className="primary"
                disabled={!selected.length}
                onClick={() => run("sync", { text: user, selected })}
              >
                {t("Sync selected")}
              </button>
            </>
          )}
          {state.projects.map((p) => (
            <details key={p.url}>
              <summary>{p.name}</summary>
              <a href={p.url} target="_blank" rel="noreferrer">
                {t("Repository")}
              </a>
              {p.signals.map((s, i) => (
                <a
                  className="resource"
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {s.label} · {s.kind} · {s.path}
                </a>
              ))}
              <button
                onClick={() =>
                  run(
                    "question",
                    {
                      topic: p.name,
                      text:
                        "In " +
                        p.name +
                        ", how did you implement and test " +
                        (p.signals[0]?.label || "your main feature") +
                        "? What trade-off did you make?",
                    },
                    "/interview",
                  )
                }
              >
                {t("Practice project question")}
              </button>
              <Confirm topic={p.name} run={run} />
            </details>
          ))}
        </section>
      </div>
    </>
  );
}
