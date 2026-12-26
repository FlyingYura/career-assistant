import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bell,
  Clock,
  Check,
  RefreshCw,
  ChartNoAxesColumn,
} from "lucide-react";
import { useText } from "./i18n";
import { getBriefing, updateBriefing } from "./api";
import "./briefing.css";

export function useBriefing(session, user, state) {
  const key = ["briefing", user, session],
    client = useQueryClient();
  const ready = state.onboarded !== undefined;
  const query = useQuery({
    queryKey: key,
    queryFn: () => getBriefing(session),
    enabled: ready,
    refetchInterval: (q) => (q.state.data?.checking ? 4000 : 60000),
    retry: false,
    gcTime: 0,
  });
  const op = useMutation({
    mutationFn: (body) => updateBriefing({ ...body, session_id: session }),
    onSuccess: (data) => client.setQueryData(key, data),
  });
  useEffect(() => {
    if (ready) client.invalidateQueries({ queryKey: key });
  }, [state]);
  return {
    data: query.data,
    failed: op.error || query.error,
    pending: op.isPending || query.data?.checking,
    change: op.mutate,
  };
}

export function InboxButton({ show, feed }) {
  const t = useText(),
    count = feed.data?.items.length || 0;
  return (
    <button
      className="icon inbox-launch"
      aria-label={t("Notifications") + " · " + count}
      title={t("Notifications")}
      onClick={show}
    >
      <Bell />
      {count > 0 && <b>{count > 9 ? "9+" : count}</b>}
    </button>
  );
}

export function Briefing({ feed, show }) {
  const t = useText(),
    d = feed.data;
  if (!d) return null;
  const top = d.items[0];
  return (
    <section className="today-strip" aria-label={t("Daily briefing")}>
      <div>
        <small>
          {t("Daily briefing")} · {d.date}
        </small>
        <h2>
          {top
            ? t(top.label) + " · " + top.title
            : t(d.last ? "All caught up" : "Check for new vacancies")}
        </h2>
        <div className="today-numbers">
          {[
            [d.matches, "New matches"],
            [d.due, "Follow-ups due"],
            [d.interviews, "Interviews this week"],
            [d.lessons, "Open topics"],
          ].map(([count, title]) => (
            <span key={title}>
              <b>{count}</b> {t(title)}
            </span>
          ))}
        </div>
      </div>
      <button onClick={show}>
        {t("View briefing")} <ArrowUpRight size={16} />
      </button>
    </section>
  );
}

const kinds = {
  jobs: "New matches",
  deadlines: "Application reminders",
  learning: "Learning",
  projects: "Projects",
  interviews: "Interview scores",
  closures: "Unavailable listings",
  coaching: "Opportunity coaching",
};
const time = (stamp) =>
  new Date(stamp * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
function Notice({ item: i, feed, actions, run, go, close, busy }) {
  const t = useText();
  function button(label, fn) {
    return (
      <button
        disabled={busy}
        onClick={() => {
          close();
          fn();
        }}
      >
        {t(label)}
        <ArrowUpRight size={14} />
      </button>
    );
  }
  return (
    <article className="notice">
      <div className="notice-top">
        <small>
          {t(i.label)} {i.date && " · " + i.date}
        </small>
        <button
          disabled={feed.pending}
          title={t("Snooze 24 hours")}
          aria-label={t("Snooze 24 hours")}
          onClick={() => feed.change({ action: "snooze", key: i.key })}
        >
          <Clock />
        </button>
        <button
          disabled={feed.pending}
          title={t("Dismiss")}
          aria-label={t("Dismiss")}
          onClick={() => feed.change({ action: "dismiss", key: i.key })}
        >
          <Check />
        </button>
      </div>
      <h3>{i.title}</h3>
      {i.company && (
        <p>{[i.company, i.location, i.salary].filter(Boolean).join(" · ")}</p>
      )}
      {i.kind === "jobs" && (
        <p>
          {[
            i.rank != null ? i.rank + "% " + t("Portfolio match") : null,
            ...i.matches,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {i.count && (
        <p>
          {t("Missing or partial evidence in saved roles")} · {i.count}
        </p>
      )}
      {i.skills && (
        <p>
          {t("Repository scan found no evidence for")} {i.skills.join(", ")}
        </p>
      )}
      {i.kind === "coaching" && (
        <p>
          {i.score}% · {t("Verified skills")} · {i.evidence.join(", ")}
        </p>
      )}
      {i.scores && (
        <>
          <p>
            {i.scores.map((n) => n + "/10").join(" → ")} · {i.below}/
            {i.scores.length} {t("below 7/10")}
          </p>
          {!!i.repeated.length && (
            <p>
              {t("Repeatedly missing")} · {i.repeated.join(" · ")}
            </p>
          )}
        </>
      )}
      {i.kind === "interviews" && !i.scores && (
        <p>
          {i.before}/10 → {i.score}/10
        </p>
      )}
      {i.kind === "closures" && (
        <p>
          {t(
            "Review the original listing before changing your application status.",
          )}
        </p>
      )}
      <div className="row">
        {i.kind === "jobs" && (
          <>
            <a href={i.url} target="_blank" rel="noreferrer">
              {i.source} ↗
            </a>
            <button disabled={busy} onClick={() => actions.captureUrl(i.url)}>
              {t("Save vacancy")}
            </button>
          </>
        )}
        {i.kind === "projects" &&
          button("Review projects", () =>
            go("/library?repo=" + encodeURIComponent(i.url)),
          )}
        {i.kind === "coaching" &&
          button("Prepare application", () =>
            actions.workflow("package", t("Prepare application"), i.job),
          )}
        {i.kind === "interviews" &&
          button("Practice", async () => {
            if (
              i.track === "vacancy" &&
              i.role &&
              !(await run("select", { job: i.role }))
            )
              return;
            await run(
              "question",
              {
                topic: i.topic,
                adaptive: true,
                track: i.track || "technical",
                project: i.project || "",
              },
              "/interview",
            );
          })}
        {i.scores &&
          button("Build plan", () =>
            go("/learning?topic=" + encodeURIComponent(i.topic)),
          )}
        {i.kind === "learning" &&
          button(i.station ? "Continue learning" : "Build plan", () =>
            go(
              "/learning?" +
                (i.station ? "station" : "topic") +
                "=" +
                encodeURIComponent(i.topic),
            ),
          )}
        {i.label === "Upcoming interview" &&
          button("Prepare interview", () =>
            actions.workflow("prep", t("Prepare interview"), i.job),
          )}
        {i.job &&
          button("Applications", () =>
            run("select", { job: i.job }, "/applications"),
          )}
      </div>
    </article>
  );
}
export function Inbox(props) {
  const t = useText(),
    { feed, state } = props,
    d = feed.data;
  const [tab, set] = useState("Today");
  if (!d) return <p role="status">{feed.failed?.message || t("Loading…")}</p>;
  const prefs = state.preferences || {};
  const portfolio = prefs.portfolio ?? true;
  const mode = portfolio ? prefs.portfolioCategory : prefs.manualCategory;
  const settings = (hours, muted) =>
    feed.change({ action: "settings", hours, muted });
  return (
    <div className="briefing-panel">
      <div className="brief-tabs">
        {["Today", "Market insights", "Settings"].map((label) => (
          <button
            key={label}
            aria-pressed={tab === label}
            onClick={() => set(label)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className="scan-summary">
        <div>
          <strong>
            {[portfolio ? t("My portfolio") : t("By category"), mode]
              .filter(Boolean)
              .join(" · ")}
          </strong>
          <small>
            {d.last
              ? t("Last check") + " · " + time(d.last)
              : t("No successful check yet")}
          </small>
        </div>
        <button
          disabled={feed.pending || props.busy}
          onClick={() => feed.change({ action: "scan" })}
        >
          <RefreshCw size={15} />
          {t(feed.pending ? "Checking…" : "Check now")}
        </button>
      </div>
      {feed.failed && <p role="alert">{feed.failed.message}</p>}
      {d.stale && (
        <p role="status">
          {t(
            "Preferences or evidence changed. Check again to refresh results.",
          )}
        </p>
      )}
      {d.error && (
        <p role="alert">
          {t(
            d.error === "profile"
              ? "Add skills or a target role in Profile, or save a category in Discover."
              : "Job boards unavailable. Showing the last successful check.",
          )}
        </p>
      )}
      {d.failed?.length > 0 && (
        <p role="status">
          {t("Incomplete results")} · {d.failed.join(", ")}
        </p>
      )}
      {tab === "Today" && (
        <>
          <small>{t("Matches first seen in the last seven days.")}</small>
          {!d.items.length && <p>{t("No pending notifications")}</p>}
          {d.items.map((item) => (
            <Notice key={item.key} item={item} {...props} />
          ))}
        </>
      )}
      {tab === "Market insights" && (
        <section className="market-sample">
          <h3>
            <ChartNoAxesColumn size={19} /> {t("Skills in listings")}
          </h3>
          {d.sample > 0 ? (
            <>
              <p>
                {d.categories.join(" · ")} · {d.sample} {t("unique listings")}
              </p>
              <small>
                {t(
                  "Latest feed sample before personal filters. A listing can mention several skills.",
                )}
              </small>
              {d.skills.map(([name, n]) => (
                <div key={name}>
                  <span>{name}</span>
                  <progress value={n} max={d.sample} />
                  <b>
                    {n} · {Math.round((100 * n) / d.sample)}%
                  </b>
                </div>
              ))}
              {!d.skills.length && <p>{t("No recognized skills")}</p>}
            </>
          ) : (
            <p>{t("Check vacancies to collect a sample.")}</p>
          )}
        </section>
      )}
      {tab === "Settings" && (
        <>
          <label className="watch-setting">
            {t("Automatic checks")}
            <select
              disabled={feed.pending}
              value={d.hours}
              onChange={(e) => settings(Number(e.target.value), d.muted)}
            >
              {[0, 6, 12, 24].map((h) => (
                <option key={h} value={h}>
                  {h ? t("Every") + " " + h + " h" : t("Off")}
                </option>
              ))}
            </select>
          </label>
          {d.hours > 0 && (
            <small>
              {t("Next check")} ·{" "}
              {d.next > Date.now() / 1000 ? time(d.next) : t("Within a minute")}
            </small>
          )}
          <p>
            {t(
              "Checks run while the backend is running. They use your saved Discover filters and profile limits. Alerts appear here in the app.",
            )}
          </p>
          <button
            onClick={() => {
              props.close();
              props.go("/discover");
            }}
          >
            {t("Discover")} ↗
          </button>
          {Object.entries(kinds).map(([k, title]) => (
            <label className="watch-setting" key={k}>
              {t(title)}
              <input
                type="checkbox"
                checked={!d.muted.includes(k)}
                disabled={feed.pending}
                onChange={(e) =>
                  settings(
                    d.hours,
                    e.target.checked
                      ? d.muted.filter((v) => v !== k)
                      : [...d.muted, k],
                  )
                }
              />
            </label>
          ))}
          <button
            disabled={!d.hidden || feed.pending}
            onClick={() => feed.change({ action: "restore" })}
          >
            {t("Restore hidden alerts")} · {d.hidden}
          </button>
        </>
      )}
    </div>
  );
}
