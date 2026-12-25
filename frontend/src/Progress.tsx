import { useState } from "react";
import { useText } from "./i18n";
import type { Workspace } from "./model";

type Attempt = Workspace["history"][number];
function average(records: Attempt[]) {
  return records.reduce((sum, h) => sum + h.score, 0) / records.length;
}

export function InterviewStats({
  state,
  practice,
}: {
  state: Workspace;
  practice: (topic: string) => void;
}) {
  const t = useText();
  const [local, scope] = useState(true);
  const records = local
    ? state.history.filter((h) => h.job === state.active)
    : state.history;
  const groups = new Map<string, Attempt[]>();
  for (const h of records) {
    const name = h.topic || t("General");
    groups.set(name, [...(groups.get(name) ?? []), h]);
  }
  const recent = records.slice(-12);
  const half = Math.min(5, Math.floor(records.length / 2));
  const delta = half
    ? average(records.slice(-half)) - average(records.slice(-2 * half, -half))
    : 0;
  return (
    <section className="panel insights">
      <div className="row spread">
        <h2>{t("Interview analytics")}</h2>
        <div className="row">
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
        <small>{t("Score an answer to see your progress.")}</small>
      ) : (
        <>
          <div className="row metrics">
            <div>
              <small>{t("Answers")}</small>
              <b>{records.length}</b>
            </div>
            <div>
              <small>{t("Average")}</small>
              <b>{average(records).toFixed(1)}/10</b>
            </div>
            <div>
              <small>{t("Best")}</small>
              <b>{Math.max(...records.map((h) => h.score))}/10</b>
            </div>
            {half > 0 && (
              <div>
                <small>
                  {t("Change")} · {half} vs {half}
                </small>
                <b>
                  {delta > 0 ? "+" : ""}
                  {delta.toFixed(1)}
                </b>
              </div>
            )}
            <div className="trend" aria-label={t("Recent scores")}>
              {recent.map((h, i) => (
                <div title={h.question} key={i}>
                  <span>{h.score}</span>
                  <i style={{ height: 4 + h.score * 4 }} />
                </div>
              ))}
            </div>
          </div>
          <details>
            <summary>
              {t("Practice by topic")} · {groups.size}
            </summary>
            {[...groups]
              .sort((a, b) => average(a[1]) - average(b[1]))
              .map(([name, list]) => (
                <div className="row topic-line" key={name}>
                  <strong>{name}</strong>
                  <progress value={average(list)} max={10} />
                  <span>
                    {average(list).toFixed(1)}/10 · {list.length}
                  </span>
                  <button onClick={() => practice(name)}>
                    {t("Practice")}
                  </button>
                </div>
              ))}
          </details>
        </>
      )}
    </section>
  );
}

export function Roadmap({ state }: { state: Workspace }) {
  const t = useText();
  const plan = state.learning_plan ?? [];
  if (!plan.length) return null;
  const done = (topic: string) =>
    (state.practice[topic]?.checks?.length ?? 0) >= 3;
  const next = plan.find((item) => !done(item.topic));
  const total = plan.filter((item) => done(item.topic)).length;
  const pace = state.weekly_topics || 2;
  return (
    <div className="panel journey">
      <div className="row spread">
        <h2>
          {next ? t("Next up") + " · " + next.topic : t("Roadmap complete")}
        </h2>
        <span>
          {total}/{plan.length} {t("topics complete")}
        </span>
      </div>
      <progress value={total} max={plan.length} />
      <div className="weeks">
        {Array.from({ length: Math.ceil(plan.length / pace) }, (_, i) => (
          <section key={i}>
            <small>
              {t("Week")} {i + 1}
            </small>
            {plan.slice(i * pace, (i + 1) * pace).map((item, j) => (
              <button
                key={item.topic}
                onClick={() =>
                  document
                    .getElementById("lesson-" + (i * pace + j))
                    ?.scrollIntoView({ block: "start" })
                }
              >
                {done(item.topic) ? "✓ " : next === item ? "→ " : "○ "}
                {item.topic}
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
