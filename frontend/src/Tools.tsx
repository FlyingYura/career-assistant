import { useText } from "./i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Mic, Volume2, Trash2, Upload, ArrowUpRight } from "lucide-react";
import Markdown from "./components/Markdown";
import * as api from "./api";
import { Props, Job, Workspace } from "./model";

import { Export, asRows, sourceLine, rowText } from "./Export";
import type { ResumeRow } from "./model";
import { ResumeEditor } from "./ResumeEditor";
import type { Template } from "./model";
import { InterviewStats, Roadmap } from "./Progress";
// Normalize both one-heading-per-project résumés and grouped project sections.
function groupProjects(text: string, entries: string[]) {
  const parts = text.split(/(?=^##[ \t]+)/m);
  const projects: string[] = [];
  const rest: string[] = [];
  let at = -1;
  for (const part of parts) {
    const heading = part.match(
      /^##[ \t]+(?:(?:relevant|selected|personal|github) )?projects?[ \t]*([:–-][^\n]*)?$/im,
    );
    if (!heading) {
      rest.push(part.trim());
      continue;
    }
    if (at < 0) at = rest.length;
    const title = heading[1]?.slice(1).trim();
    const body = part.slice(heading[0].length).trim();
    if (title || body)
      projects.push([title && "### " + title, body].filter(Boolean).join("\n"));
  }
  if (at < 0) {
    at = rest.findIndex((p) =>
      /^## (?:soft skills|languages|interests|references)\b/i.test(p),
    );
    if (at < 0) at = rest.length;
  }
  if (projects.length || entries.length)
    rest.splice(
      at,
      0,
      ["## Relevant projects", ...projects, ...entries].join("\n\n"),
    );
  return rest.filter(Boolean).join("\n\n");
}

// Only repair an untouched PDF prefix. Keep user edits and saved versions intact.
export function repairLayout(text: string, previous: string, layout: string) {
  const raw = previous.trim().split(/\r?\n/);
  const lines = text.split(/\r?\n/);
  if (
    !previous.trim() ||
    !layout.trim() ||
    raw.some((line, i) => line.trim() !== lines[i]?.trim())
  )
    return text;
  const tail = lines.slice(raw.length).join("\n").trim();
  if (
    tail &&
    !/^##\s+(?:(?:relevant|selected|personal|github) )?projects?\b/i.test(tail)
  )
    return text;
  return tail ? groupProjects(layout + "\n\n" + tail, []) : layout;
}

function hasProject(text: string | undefined, title: string) {
  return (
    text?.split("\n").some(
      (line) =>
        line
          .replace(/^(?:###\s+|##\s+Relevant project:\s*)/i, "")
          .trim()
          .toLowerCase() === title.toLowerCase(),
    ) ?? false
  );
}

function removeProject(text: string, title: string) {
  const lines = text.split("\n");
  const start = lines.findIndex(
    (line) => /^#{2,3}\s/.test(line.trim()) && hasProject(line, title),
  );
  if (start === -1) return text;
  const end = lines.findIndex((line, i) => i > start && /^#{1,3}\s/.test(line));
  lines.splice(start, (end === -1 ? lines.length : end) - start);
  return groupProjects(lines.join("\n"), []);
}

function Resume({
  job,
  run,
  base = false,
  general,
}: {
  job: Partial<Job>;
  run: Props["run"];
  base?: boolean;
  general?: Workspace["base_resume"];
}) {
  const t = useText();
  const client = useQueryClient();
  const key = ["resume-draft", job.id ?? "base", job.draft_id ?? ""];
  const draft = client.getQueryData<{
    text: string;
    template: Template;
    layout: ResumeRow[] | null;
  }>(key);
  const [template, style] = useState<Template>(
    draft?.template ?? job.template ?? "Modern",
  );
  const source = useQuery<{ text: string; previous?: string }>({
    queryKey: ["resume-source"],
    queryFn: api.resumeSource,
    enabled: base || !!(job.original || job.resume || draft),
    gcTime: 0,
  });

  const suggestions = job.suggestions || [];
  const portfolio = suggestions.filter((s) => s.project);
  function compose() {
    // Only use grounded rewrites for an exact source line. Evidence snippets
    // without a corresponding résumé line are not standalone paragraphs.
    const doc = (job.original || "")
      .split("\n")
      .map(
        (line) =>
          suggestions.find(
            (s) => !s.project && s.original && s.original === line,
          )?.text ?? line,
      )
      .join("\n");
    return groupProjects(
      doc,
      portfolio
        .slice(0, 3)
        .filter((s) => !hasProject(doc, s.skill))
        .map((s) => s.text),
    );
  }
  const [{ text, layout }, change] = useState(() => {
    const useSaved =
      job.resume && (job.draft_saved !== false || !suggestions.length);
    return {
      text: draft?.text ?? (useSaved ? job.resume! : compose()),
      layout: draft ? draft.layout : useSaved ? (job.layout ?? null) : null,
    };
  });
  // Preserve styled paragraphs when suggestions, project picks or source edits
  // move lines around. Never apply formatting to an unrelated line by index.
  function set(next: string | ((text: string) => string)) {
    change((old) => {
      const value = typeof next === "string" ? next : next(old.text);
      if (value === old.text) return old;
      if (!old.layout) return { text: value, layout: null };
      const pool = new Map<string, ResumeRow[]>();
      for (const row of old.layout) {
        const key = sourceLine(row);
        if (!pool.has(key)) pool.set(key, []);
        pool.get(key)!.push(row);
      }
      const rows = asRows(value).map(
        (row) => pool.get(sourceLine(row))?.shift() ?? row,
      );
      return { text: value, layout: rows };
    });
  }
  function edit(rows: ResumeRow[]) {
    const value = rows.map(sourceLine).join("\n");
    change((old) => {
      const previous = old.layout ?? asRows(old.text);
      const same =
        rows.length === previous.length &&
        rows.every((r, i) => sourceLine(r) === sourceLine(previous[i]));
      return {
        text: same
          ? old.text
          : rows.some((r) => rowText(r).trim())
            ? value
            : "",
        layout: rows,
      };
    });
  }
  const compareLayout = (rows?: ResumeRow[] | null) =>
    JSON.stringify(rows ?? null, [
      "kind",
      "align",
      "runs",
      "text",
      "font",
      "size",
      "color",
      "bold",
      "italic",
      "underline",
    ]);
  const formatChanged = compareLayout(layout) !== compareLayout(job.layout);
  useEffect(() => {
    const imported = source.data;
    if (imported?.previous && !layout)
      set((current) =>
        repairLayout(current, imported.previous!, imported.text),
      );
  }, [source.data]);
  useEffect(() => {
    const dirty =
      formatChanged ||
      text.trim() !== (job.resume ?? "") ||
      template !== (job.template ?? "Modern");
    if (dirty) client.setQueryData(key, { text, template, layout });
    else client.removeQueries({ queryKey: key, exact: true });
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [text, template, layout, formatChanged, job.resume, job.template]);
  const saved =
    !formatChanged &&
    text.trim() === job.resume &&
    template === (job.template ?? "Modern") &&
    !job.stale;
  function discard() {
    return !text.trim() || saved || window.confirm(t("Replace unsaved edits?"));
  }
  return (
    <>
      <div className="row actions">
        {!base && (
          <button
            className="primary"
            onClick={() => discard() && run("tailor", { job: job.id })}
          >
            {t("Tailor résumé")}
          </button>
        )}
        {base && source.data?.text && (
          <button
            onClick={() => {
              if (discard()) change({ text: source.data.text, layout: null });
            }}
          >
            {t("Load from Library")}
          </button>
        )}
        {general?.resume && (
          <button
            onClick={() => {
              if (discard()) {
                change({
                  text: general.resume!,
                  layout: general.layout ?? null,
                });
                style(general.template ?? "Modern");
              }
            }}
          >
            {t("Use general résumé")}
          </button>
        )}
        <button
          disabled={!text.trim() || text.length > 40000 || saved}
          onClick={() =>
            run("resume", { text, layout, template, base, job: job.id })
          }
        >
          {saved ? t("Saved") : t("Save version")}
        </button>
        {text.trim() && (
          <Export
            text={text}
            layout={layout}
            name="Resume"
            template={template}
          />
        )}
      </div>
      {portfolio.length > 0 && (
        <details className="picks">
          <summary>
            {t("Relevant projects")}{" "}
            <small>
              {portfolio.filter((s) => hasProject(text, s.skill)).length}/
              {portfolio.length}
            </small>
          </summary>
          <div className="repo-picker">
            {portfolio.map((s) => (
              <label key={s.source} className="check" title={s.evidence}>
                <input
                  type="checkbox"
                  checked={hasProject(text, s.skill)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? groupProjects(text, [s.text])
                        : removeProject(text, s.skill),
                    )
                  }
                />
                {s.skill}
              </label>
            ))}
          </div>
        </details>
      )}
      <ResumeEditor
        doc={job}
        layout={layout}
        edit={edit}
        text={text}
        set={set}
        template={template}
        style={style}
        load={(value, name, rows) => {
          if (!discard()) return;
          change({ text: value, layout: rows ?? null });
          style(name);
        }}
      />
      {job.stale && (
        <p className="missing">
          {t("Evidence changed. Review your saved résumé before exporting.")}
        </p>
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
export function Documents({ job, state, run }: Props) {
  const t = useText();
  const [tab, select] = useState("tailored");
  const active = job ? tab : "general";
  return (
    <>
      <h1>{t("Documents")}</h1>
      {job && (
        <div className="document-tabs" role="group" aria-label={t("Documents")}>
          {Object.entries({
            tailored: "Tailored résumé",
            general: "General résumé",
            letters: "Cover letters",
          }).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={active === id}
              onClick={() => select(id)}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
      {active === "general" ? (
        <Resume key="base" job={state.base_resume} base run={run} />
      ) : job && active === "tailored" ? (
        <Resume
          key={job.id + job.draft_id}
          job={job}
          run={run}
          general={state.base_resume}
        />
      ) : null}
      {job && (
        <div hidden={active !== "letters"}>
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
        </div>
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

  const [params] = useSearchParams();
  const [topic, set] = useState(params.get("topic") || "");
  const [pace, schedule] = useState(state.weekly_topics || 2);
  return (
    <>
      <h1>{t("Learning roadmap")}</h1>
      <p>
        {t(
          "Build a plan from skill gaps and weak interview answers, or choose a topic.",
        )}
      </p>
      <form
        className="plan-controls actions"
        onSubmit={(e) => {
          e.preventDefault();
          run("plan", { topic, weekly_topics: pace });
        }}
      >
        <input
          placeholder={t("Optional topic")}
          value={topic}
          onChange={(e) => set(e.target.value)}
        />
        <label className="weekly-pace">
          <span>{t("Topics per week")}</span>
          <select value={pace} onChange={(e) => schedule(+e.target.value)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button className="primary">{t("Build plan")}</button>
      </form>
      <Roadmap state={state} />
      <div className="grid equal">
        {state.learning_plan?.map((item, i) => (
          <div id={"lesson-" + i} key={item.topic}>
            <Task item={item} state={state} run={run} />
          </div>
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
  const [adaptive, adapt] = useState(true);
  const q = state.interview.current_question;
  const mic = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const [listening, listen] = useState(false);
  useEffect(() => {
    set("");
    listen(false);
    msg("");
    return () => {
      mic.current?.abort();
      mic.current = null;
      window.speechSynthesis?.cancel();
    };
  }, [q, state.active]);
  const Speech =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;
  function record() {
    if (mic.current) {
      mic.current.stop();
      return;
    }
    window.speechSynthesis?.cancel();
    let current: any = null,
      enabled = true,
      base = answer.trimEnd(),
      latest = base;
    let restart: ReturnType<typeof setTimeout>,
      timeout: ReturnType<typeof setTimeout>;
    function dispose() {
      enabled = false;
      clearTimeout(restart);
      clearTimeout(timeout);
      const old = current;
      current = null;
      mic.current = null;
      old?.abort();
    }
    function finish(error = "") {
      dispose();
      listen(false);
      msg(error);
    }
    function start() {
      if (!enabled) return;
      const r = (current = new Speech());
      r.lang = "en-US";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (event: any) => {
        if (current !== r || !event.results.length) return;
        // Each update replaces the current recognition session, including its interim tail.
        const words = Array.from(event.results, (result: any) =>
          result[0].transcript.trim(),
        );
        latest = [base, ...words].filter(Boolean).join(" ");
        set(latest);
      };
      r.onerror = (e: any) => {
        if (current !== r || e.error === "no-speech") return;
        finish(
          e.error === "aborted"
            ? ""
            : t("Microphone unavailable") + " · " + e.error,
        );
      };
      r.onend = () => {
        if (current !== r) return;
        current = null;
        if (!enabled) {
          finish();
          return;
        }
        // Browsers may end a continuous session after silence or a time limit.
        base = latest;
        restart = setTimeout(start, 250);
      };
      try {
        r.start();
      } catch {
        finish(t("Microphone unavailable"));
      }
    }
    mic.current = {
      abort: dispose,
      stop() {
        enabled = false;
        clearTimeout(restart);
        if (!current) {
          finish();
          return;
        }
        timeout = setTimeout(() => finish(), 1000);
        try {
          current.stop();
        } catch {
          finish();
        }
      },
    };
    listen(true);
    msg("");
    start();
  }
  return (
    <>
      <h1>{t("Mock interview")}</h1>
      <InterviewStats
        state={state}
        practice={(value) => {
          setTopic(value);
          adapt(true);
        }}
      />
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
              disabled={listening}
              onClick={() => run("question", { topic, adaptive })}
            >
              {q ? t("Skip question") : t("Start interview")}
            </button>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={adaptive}
              onChange={(e) => adapt(e.target.checked)}
            />
            {t("Adaptive follow-ups")}
          </label>
          {q && (
            <>
              <small>
                {state.interview.topic} ·{" "}
                {t(state.interview.mode || "Question")}
              </small>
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
                  <button aria-pressed={listening} onClick={record}>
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
                <small>
                  {" "}
                  · {h.topic} {h.at && new Date(h.at).toLocaleString()}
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
  githubId?: string;
};
export function Library({
  state,
  run,
  kb,
  refresh,
  githubId,
  setup,
}: LibraryProps & { setup?: boolean }) {
  const t = useText();

  const [draft, setDraft] = useState<string>();
  const [lookup, setLookup] = useState<string | null>(null);
  const [selected, pick] = useState<string[]>([]);
  const linked = Boolean(githubId) && draft === undefined;
  const query = useQuery<{ user: string; repos: string[] }>({
    queryKey: ["public-repos", linked ? githubId : null, lookup],
    queryFn: () => api.projects(lookup ?? "", linked ? githubId : undefined),
    enabled: linked || lookup !== null,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const repos = query.data?.repos;
  const user = query.data?.user ?? draft ?? "";
  function edit(value?: string) {
    setDraft(value);
    setLookup(null);
    pick([]);
  }
  return (
    <>
      {!setup && <h1>{t("Library")}</h1>}
      <div className={setup ? "" : "grid equal"}>
        {!setup && (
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
        )}
        <section className="panel">
          <h2>{t("GitHub projects")}</h2>
          <p>
            {t(
              "Inspect public repositories. Sync replaces the previous import. Confirm personal contributions separately.",
            )}
          </p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              pick([]);
              if (linked || lookup !== null) query.refetch();
              else setLookup(user.trim());
            }}
          >
            <input
              placeholder={t("GitHub username")}
              aria-label={t("GitHub username")}
              value={user}
              onChange={(e) => edit(e.target.value)}
            />
            <button disabled={query.isFetching}>
              {t(
                query.isFetching
                  ? "Searching…"
                  : linked
                    ? "Refresh"
                    : "Find repos",
              )}
            </button>
            {githubId && !linked && (
              <button type="button" onClick={() => edit()}>
                {t("Use linked GitHub")}
              </button>
            )}
          </form>
          {linked && query.data && (
            <small>
              {t("GitHub linked")} · @{user}
            </small>
          )}
          {query.error && <p role="alert">{query.error.message}</p>}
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
                disabled={!selected.length || query.isFetching}
                onClick={() => run("sync", { text: user, selected })}
              >
                {t("Sync selected")}
              </button>
            </>
          )}
          {state.projects.map((p) => (
            <details key={p.url}>
              <summary>{p.name}</summary>
              {p.summary && <p>{p.summary}</p>}
              {p.checks && (
                <>
                  <small>
                    {t("Source files")} ·{" "}
                    {Object.entries(p.languages ?? {})
                      .map(([lang, n]) => lang + " × " + n)
                      .join(" / ")}
                  </small>
                  <div className="row">
                    {Object.entries(p.checks).map(([label, found]) => (
                      <span key={label} className="tag">
                        {found ? "✓ " : "? "}
                        {t(label)}
                      </span>
                    ))}
                  </div>
                  <p>
                    {t(
                      "A question mark means no evidence in the scanned files.",
                    )}{" "}
                    {p.truncated && t("Partial scan")}
                  </p>
                </>
              )}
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
