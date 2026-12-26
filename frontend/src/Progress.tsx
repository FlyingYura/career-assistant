import { useState, useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import Markdown from "./components/Markdown";
import { useText } from "./i18n";
import { tracks, type Workspace } from "./model";

type Attempt = Workspace["history"][number];
function average(records: Attempt[]) {
  return records.reduce((sum, h) => sum + h.score, 0) / records.length;
}

// Older workspaces store the full evaluation as Markdown. Preserve the
// reference, suggested examples and resource links after the rubric.
export function Assessment({ entry }: { entry: Attempt }) {
  const t = useText();
  const raw = entry.feedback || "";
  const [intro, ...parts] = raw
    .replace(/^\*\*Score: [\d.]+\/10\*\*\s*/, "")
    .split(/^(Covered|Missing|Tip):[ \t]*/m);
  const fields = new Map<string, string>();
  let extra = intro;
  for (let i = 0; i < parts.length; i += 2) {
    const [first, ...rest] = parts[i + 1].split("\n");
    fields.set(parts[i], first);
    extra += rest.join("\n") + "\n";
  }
  return (
    <div className="rubric">
      {["Covered", "Missing", "Tip"].map((label) => {
        const text = fields.get(label);
        const lines =
          label === "Missing" && entry.missing?.length
            ? entry.missing
            : text
              ? label === "Tip"
                ? [text]
                : text.split("; ")
              : [];
        return (
          <div key={label}>
            <h3>{t(label)}</h3>
            {lines.length ? (
              lines.map((line, i) => <p key={i}>{line}</p>)
            ) : (
              <span>—</span>
            )}
          </div>
        );
      })}
      {extra.trim() && (
        <div className="iv-extra">
          <Markdown>{extra.trim()}</Markdown>
        </div>
      )}
    </div>
  );
}

export function InterviewStats({
  state,
  practice,
  disabled,
}: {
  state: Workspace;
  practice: (topic: string, attempt: Attempt) => void;
  disabled: boolean;
}) {
  const t = useText();
  const [local, scope] = useState(true);
  const [params] = useSearchParams();
  const entry =
    params.get("view") === "history" ? Number(params.get("entry")) : -1;
  useLayoutEffect(() => {
    if (entry >= 0) scope(false);
  }, [entry]);
  const records = local
    ? state.history.filter((h) => h.job === state.active)
    : state.history;
  const groups = new Map<string, Attempt[]>();
  for (const h of records) {
    const name = h.topic || "";
    groups.set(name, [...(groups.get(name) ?? []), h]);
  }
  const recent = records.slice(-12);
  const half = Math.min(5, Math.floor(records.length / 2));
  const delta = half
    ? average(records.slice(-half)) - average(records.slice(-2 * half, -half))
    : 0;
  const x = (i: number) =>
    recent.length === 1 ? 50 : 4 + (i * 92) / (recent.length - 1);
  const y = (score: number) => 100 - score * 10;
  return (
    <section id="stats" className="iv-stats">
      <div className="iv-row">
        <h2>{t("Interview analytics")}</h2>
        <div className="iv-switch">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              aria-pressed={local === value}
              onClick={() => scope(value)}
            >
              {t(
                value
                  ? state.active
                    ? "Active role"
                    : "General"
                  : "All roles",
              )}
            </button>
          ))}
        </div>
      </div>
      {!records.length ? (
        <p>{t("Score an answer to see your progress.")}</p>
      ) : (
        <>
          <div className="metrics">
            <div>
              <b>
                {average(records).toFixed(1)}
                <small>/10</small>
              </b>
              {t("Average")}
            </div>
            <div>
              <b>{Math.max(...records.map((h) => h.score))}</b>
              {t("Best")}
            </div>
            {half > 0 && (
              <div>
                <b>
                  {delta > 0 ? "+" : ""}
                  {delta.toFixed(1)}
                </b>
                {half === 1 ? (
                  t("Last vs previous")
                ) : (
                  <>
                    {t("Change")} · {half} vs {half}
                  </>
                )}
              </div>
            )}
            <div>
              <b>{records.length}</b>
              {t("Answers")}
            </div>
          </div>
          <figure className="iv-plot" aria-label={t("Recent scores")}>
            {[0, 5, 10].map((n) => (
              <span key={n} style={{ top: y(n) + "%" }}>
                {n}
              </span>
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
                points={recent.map((h, i) => x(i) + "," + y(h.score)).join(" ")}
              />
            </svg>
            {recent.map((h, i) => (
              <strong
                title={h.question}
                key={i}
                style={{ left: x(i) + "%", top: y(h.score) + "%" }}
              >
                {h.score}
              </strong>
            ))}
          </figure>
          <h3>{t("Practice by topic")}</h3>
          {[...groups]
            .sort((a, b) => average(a[1]) - average(b[1]))
            .map(([name, list]) => (
              <div className="iv-topic" key={name}>
                <strong>{name || t("General")}</strong>
                <progress
                  aria-label={name || t("General")}
                  value={average(list)}
                  max={10}
                />
                <span>
                  {average(list).toFixed(1)}/10 · {list.length}{" "}
                  {t(list.length === 1 ? "answer" : "answers")}
                </span>
                <button
                  disabled={disabled}
                  onClick={() => practice(name, list[list.length - 1])}
                >
                  {t("Practice")}
                </button>
              </div>
            ))}
        </>
      )}
      <h2>{t("Interview history")}</h2>
      {!records.length && (
        <p>{t("Scored answers and feedback will appear here.")}</p>
      )}
      {records
        .slice()
        .reverse()
        .map((h, i) => (
          <details
            id={h === state.history[entry] ? "history" : undefined}
            open={h === state.history[entry] || undefined}
            key={[h.job, h.at, h.question, records.length - i].join("-")}
          >
            <summary>
              {h.score}/10 · {h.question}
            </summary>
            <small>
              {[
                state.jobs.find((j) => j.id === h.job)?.vacancy.title,
                h.track && t(tracks[h.track]),
                h.topic,
                h.at && new Date(h.at).toLocaleString(),
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
            <h3>{t("Your answer")}</h3>
            <p className="iv-response">{h.answer}</p>
            <Assessment entry={h} />
            <button
              disabled={disabled}
              onClick={() => practice(h.topic || "", h)}
            >
              {t("Practice")}
            </button>
          </details>
        ))}
    </section>
  );
}

type Lesson = NonNullable<Workspace["learning_plan"]>[number];

export function reasonText(
  reason: string,
  t: (s: string) => string,
  short = false,
) {
  const weak = "Weak mock-interview answer";
  if (reason.startsWith(weak))
    return (
      t(weak) +
      (short
        ? reason.slice(weak.length).split(":")[0]
        : reason.slice(weak.length))
    );
  if (short && reason === "Missing must-have in this vacancy")
    return t("Missing must-have");
  return t(reason);
}

export function Roadmap({
  state,
  selected,
  current,
  select,
  children,
}: {
  state: Workspace;
  selected: number;
  current: number;
  select: (index: number) => void;
  children: React.ReactNode;
}) {
  const t = useText();
  const plan = state.learning_plan ?? [];
  const pace = state.weekly_topics || 2;
  const route = useRef<HTMLOListElement>(null);
  const [segments, draw] = useState<string[]>([]);
  const [compact, narrow] = useState(
    () => window.matchMedia("(max-width: 800px)").matches,
  );
  useLayoutEffect(() => {
    const media = window.matchMedia("(max-width: 800px)");
    const update = () => narrow(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // Measure actual stops, including wrapped labels and the inline mobile task.
  useLayoutEffect(() => {
    const list = route.current!;
    const measure = () => {
      const origin = list.getBoundingClientRect();
      const points = Array.from(list.querySelectorAll(".stop-mark"), (el) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.left + r.width / 2 - origin.left,
          y: r.top + r.height / 2 - origin.top,
        };
      });
      draw(
        points.map(({ x, y }, i) => {
          const end = points[i + 1] ?? { x, y: y + 66 };
          const mid = (end.y + y) / 2;
          return `M${x} ${y} C${x} ${mid} ${end.x} ${mid} ${end.x} ${end.y}`;
        }),
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.querySelectorAll("li").forEach((el) => observer.observe(el));
    measure();
    return () => observer.disconnect();
  }, [compact, selected, plan.length, pace]);
  const count = (item: Lesson) =>
    Math.min(3, state.practice[item.topic]?.checks?.length ?? 0);
  function activate(i: number, keyboard: boolean) {
    select(i);
    requestAnimationFrame(() => {
      const node = route.current?.querySelectorAll<HTMLElement>(".station")[i];
      if (!node) return;
      const task = document.getElementById("study-workspace");
      if (keyboard) task?.focus({ preventScroll: true });
      if (compact) node.scrollIntoView({ block: "start" });
      else if (task && task.getBoundingClientRect().top < 0)
        task.scrollIntoView({ block: "start" });
    });
  }
  return (
    <div className="study-layout">
      <ol className="weeks" ref={route} aria-label={t("Learning roadmap")}>
        <svg className="study-path" aria-hidden="true">
          <path d={segments.join(" ")} />
          {segments.map(
            (d, i) =>
              plan[i] && (
                <path
                  key={plan[i].topic}
                  d={d}
                  className="path-progress"
                  pathLength="3"
                  strokeDasharray="3"
                  strokeDashoffset={3 - count(plan[i])}
                />
              ),
          )}
        </svg>
        {plan.map((item, i) => {
          const done = count(item) === 3,
            here = current === i,
            open = selected === i;
          return (
            <li
              key={item.topic}
              className={i % 4 === 1 || i % 4 === 2 ? "bend" : ""}
            >
              {i % pace === 0 && (
                <span className="week-label">
                  {t("Week")} {Math.floor(i / pace) + 1}
                </span>
              )}
              <button
                type="button"
                className="station"
                aria-current={here ? "step" : undefined}
                aria-expanded={open}
                aria-controls={open ? "study-workspace" : undefined}
                data-done={done}
                onClick={(e) => activate(i, e.detail === 0)}
                onKeyDown={(e) => {
                  const next = (
                    {
                      ArrowDown: i + 1,
                      ArrowUp: i - 1,
                      Home: 0,
                      End: plan.length - 1,
                    } as Record<string, number>
                  )[e.key];
                  if (next === undefined) return;
                  e.preventDefault();
                  route.current
                    ?.querySelectorAll<HTMLButtonElement>(".station")
                    [next]?.focus();
                }}
              >
                <span className="stop-mark" aria-hidden="true">
                  {done && <Check />}
                </span>
                <span className="stop-copy">
                  <strong>{item.topic}</strong>
                  <span className="stop-reason">
                    {item.reasons
                      .map((r) => reasonText(r, t, !compact || !open))
                      .join(" · ")}
                  </span>
                </span>
                <span className="study-reader">
                  {t(done ? "Done" : here ? "Current" : "Upcoming")}
                </span>
                {here && !open && (
                  <span aria-hidden="true" className="stop-here">
                    {t("Current")}
                  </span>
                )}
              </button>
              {compact && open && children}
            </li>
          );
        })}
      </ol>
      {!compact && children}
    </div>
  );
}
