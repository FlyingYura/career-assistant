import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Upload } from "lucide-react";
import { Library } from "./Tools";
import { defaults, filterJobs, canonical } from "./Filters";
import { useText } from "./i18n";
import * as api from "./api";
import "./profile.css";

const fields = [
  ["name", "Name"],
  ["role", "Target role"],
  ["years", "Years of experience", 80],
  ["english", "English level"],
  ["city", "Preferred city"],
  ["salary", "Monthly salary · USD", 10000],
  ["skills", "Skills (comma separated)"],
  ["education", "Education"],
  ["goals", "Career goals"],
];
export function Profile(props) {
  const { state, sessionId, user, run, kb, refresh, busy } = props;
  const t = useText();
  const setup = useLocation().search.includes("setup");
  const [step, next] = useState(0);
  const [draft, edit] = useState({
    name: user.displayName || "",
    ...state.profile,
  });
  const [saved, setSaved] = useState(false);
  const files = kb?.files?.candidate ?? [];
  const { data, isError } = useQuery({
    queryKey: [
      "skills",
      sessionId,
      files,
      state.projects.map((p) => p.url),
      state.profile,
    ],
    queryFn: () => api.portfolioSkills(sessionId),
    gcTime: 0,
    enabled: !setup || step === 2,
  });
  const percent = Math.round(
    (fields.filter(([key]) => String(draft[key] ?? "").trim()).length /
      fields.length) *
      100,
  );
  async function submit(e) {
    e.preventDefault();
    const profile = { ...draft };
    for (const key of ["years", "salary"])
      profile[key] =
        profile[key] === "" || profile[key] == null
          ? null
          : Number(profile[key]);
    if (await run("profile", { profile }, setup ? "/" : undefined))
      setSaved(true);
  }
  return (
    <section className="identity">
      <div className="row spread">
        <h1>{t(setup ? "Set up your profile" : "Profile")}</h1>
        {setup ? (
          <button disabled={busy} onClick={() => run("skip_setup", {}, "/")}>
            {t("Skip setup")}
          </button>
        ) : (
          <Link to="/profile?setup">{t("Set up your profile")} ↗</Link>
        )}
      </div>
      {setup && (
        <div className="steps">
          {["Résumé", "GitHub", "Profile"].map((s, i) => (
            <button
              key={s}
              disabled={busy}
              aria-current={i === step ? "step" : undefined}
              onClick={() => next(i)}
            >
              0{i + 1} / {t(s)}
            </button>
          ))}
        </div>
      )}
      {setup && step < 2 ? (
        <div key={step} className="setup-step">
          {step === 0 ? (
            <section className="panel">
              <h2>{t("Résumé")}</h2>
              <p>{t("Upload your résumé to extract skills for matching.")}</p>
              {files.map((f) => (
                <p key={f.name}>{f.name}</p>
              ))}
              <label className="upload">
                <Upload />
                {t("Add file")} · PDF / TXT / MD
                <input
                  type="file"
                  disabled={busy}
                  accept=".md,.txt,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file)
                      refresh(() => api.uploadKbFile("candidate", file));
                    e.target.value = "";
                  }}
                />
              </label>
            </section>
          ) : (
            <Library {...props} setup />
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={() => next(step + 1)}
          >
            {t("Continue")} <ArrowRight />
          </button>
        </div>
      ) : (
        <div className="profile-grid">
          <form className="panel" onSubmit={submit}>
            <div className="row spread">
              <h2>{t("Career goals")}</h2>
              <small>{percent}%</small>
            </div>
            <progress max="100" value={percent} />
            <div className="fields">
              {fields.map(([key, label, max]) => {
                const input = {
                  value: draft[key] ?? "",
                  onChange: (e) => {
                    edit({ ...draft, [key]: e.target.value });
                    setSaved(false);
                  },
                };
                if (key === "city")
                  return (
                    <div key={key}>
                      <label>
                        {t(label)}
                        <input maxLength={500} {...input} />
                      </label>
                      <label className="remote-choice">
                        <input
                          type="checkbox"
                          checked={draft.include_remote ?? false}
                          disabled={!draft.city?.trim()}
                          onChange={(e) => {
                            edit({
                              ...draft,
                              include_remote: e.target.checked,
                            });
                            setSaved(false);
                          }}
                        />
                        {t("Include remote jobs outside my city")}
                      </label>
                    </div>
                  );
                return (
                  <label key={key}>
                    {t(label)}
                    {key === "english" ? (
                      <select {...input}>
                        <option value="">—</option>
                        {["None", "A1", "A2", "B1", "B2", "C1", "C2"].map(
                          (x) => (
                            <option key={x} value={x}>
                              {t(x)}
                            </option>
                          ),
                        )}
                      </select>
                    ) : key === "goals" ? (
                      <textarea rows={3} maxLength={500} {...input} />
                    ) : (
                      <input
                        type={max ? "number" : "text"}
                        min={0}
                        max={max}
                        maxLength={500}
                        step={key === "years" ? 0.5 : 1}
                        {...input}
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <div className="row">
              <button disabled={busy} className="primary">
                {t("Save profile")}
              </button>
              {saved && (
                <Link role="status" to="/discover?portfolio">
                  {t("Profile saved")} · {t("Discover")} ↗
                </Link>
              )}
            </div>
          </form>
          <aside className="panel">
            <h2>{draft.name || t("Profile")}</h2>
            <small>{user.email}</small>
            <p>{user.providerData.map((p) => p.providerId).join(" / ")}</p>
            <h2>{t("Local skill matches")}</h2>
            {isError && <p>{t("Search failed")}</p>}
            {Object.entries(data ?? {}).map(([key, items]) => (
              <div key={key}>
                <h3>
                  {key === "github"
                    ? "GitHub"
                    : t(key === "manual" ? "Profile" : "Résumé")}
                </h3>
                <div className="row">
                  {items.length
                    ? items.map((s) => (
                        <span className="tag" key={s}>
                          {s}
                        </span>
                      ))
                    : "—"}
                </div>
              </div>
            ))}
            <p>
              <Link to="/library">{t("Library")} ↗</Link>
            </p>
          </aside>
        </div>
      )}
    </section>
  );
}

export function Suggestions({ state, run, sessionId, busy }) {
  const t = useText();
  const p = state.profile ?? {};
  const prefs = state.preferences ?? {};
  const category = prefs.portfolioCategory || null;
  const enabled = !!(
    p.role ||
    p.skills ||
    state.projects.length ||
    prefs.portfolio ||
    Object.keys(p).length
  );
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["picks", sessionId, category, p],
    queryFn: ({ signal }) => api.discover(category, true, signal, sessionId),
    enabled: enabled && state.onboarded,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  if (!state.onboarded)
    return (
      <section className="panel suggestions row spread">
        <h2>{t("Set up your profile")}</h2>
        <div className="row">
          <button disabled={busy} onClick={() => run("skip_setup")}>
            {t("Skip setup")}
          </button>
          <Link to="/profile?setup">{t("Continue")} ↗</Link>
        </div>
      </section>
    );
  if (!enabled) return null;
  const picks = filterJobs(
    data?.jobs ?? [],
    {
      ...defaults,
      salary: p.salary || 0,
      ...prefs,
      city: p.city ? "" : prefs.city || "",
      hideSaved: true,
    },
    new Set(state.jobs.map((j) => canonical(j.vacancy.url))),
  ).slice(0, 3);
  return (
    <section className="panel suggestions">
      <div className="row spread">
        <h2>{t("Recommended vacancies")}</h2>
        <Link to="/discover?portfolio">{t("My portfolio")} ↗</Link>
      </div>
      {picks.map((j) => (
        <a
          className="pick"
          key={j.url}
          href={j.url}
          target="_blank"
          rel="noreferrer"
        >
          <b>{j.rank}%</b>
          <span>
            {j.title} · {j.company}
          </span>
          ↗
        </a>
      ))}
      {!picks.length &&
        (isFetching ? (
          t("Searching…")
        ) : isError ||
          (data?.feeds?.every((f) => !f.available) && data.feeds.length) ? (
          <button onClick={() => refetch()}>{t("Refresh")}</button>
        ) : (
          <Link to="/profile">
            {t("No new matches")} · {t("Profile")} ↗
          </Link>
        ))}
    </section>
  );
}
