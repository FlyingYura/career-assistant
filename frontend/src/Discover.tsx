import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { Bookmark, Check, Radar, RefreshCw, ArrowUpRight } from "lucide-react";
import { discover, discoverCategories } from "./api";
import { useText } from "./i18n";
import { Hint } from "./Hint";
import type { Props } from "./model";
import "./discover.css";
import {
  FilterPanel,
  defaults,
  filterJobs,
  canonical,
  type Listing,
} from "./Filters";

type Results = {
  jobs: Listing[];
  categories: string[];
  profile: Record<string, string[]>;
  feeds: {
    source: string;
    category: string;
    url: string;
    available: boolean;
  }[];
};
export default function Discover({
  state,
  run,
  busy,
  save,
  sessionId,
}: Props & {
  sessionId: string;
  busy: boolean;
  save: (url: string) => Promise<boolean>;
}) {
  const t = useText();
  const {
    portfolio: preferred = false,
    manualCategory: manual = "AI/ML",
    portfolioCategory: auto = "",
    ...saved
  } = state.preferences ?? {};
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const query = params.get("q");
  const [portfolio, mode] = useState(
    query !== null ? false : location.search.includes("portfolio") || preferred,
  );
  const [manualCategory, setManualCategory] = useState(manual);
  const [portfolioCategory, setPortfolioCategory] = useState(auto);
  const category = portfolio ? portfolioCategory : manualCategory;
  const { data: categories } = useQuery<string[]>({
    queryKey: ["discover-categories"],
    queryFn: discoverCategories,
    staleTime: Infinity,
  });
  const profileYears = state.profile?.years;
  const [filters, set] = useState({
    ...defaults,
    city: state.profile?.city || "",
    salary: state.profile?.salary || 0,
    years: profileYears === 0 ? 0 : defaults.years,
    ...saved,
    ...(query !== null ? { words: query } : {}),
    ...(params.has("remote") ? { formats: ["Remote"], city: "" } : {}),
  });
  // Prefer an exact board category. Other terms are local keyword filters.
  useEffect(() => {
    if (!query || !categories) return;
    const term = /^(ai|ml)$/i.test(query) ? "AI/ML" : query;
    const category = categories.find(
      (value) => value.toLowerCase() === term.toLowerCase(),
    );
    if (category) {
      setManualCategory(category);
      set((filters) =>
        filters.words === query ? { ...filters, words: "" } : filters,
      );
    }
  }, [categories, query]);
  const preferences = {
    ...filters,
    portfolio,
    manualCategory,
    portfolioCategory,
  };
  const unchanged =
    !!state.preferences?.manualCategory &&
    preferred === portfolio &&
    manual === manualCategory &&
    auto === portfolioCategory &&
    JSON.stringify(filters) === JSON.stringify({ ...defaults, ...saved });

  const { data, isFetching, isError, refetch } = useQuery<Results>({
    queryKey: ["discover", sessionId, category, portfolio, state.profile],
    queryFn: ({ signal }) =>
      discover(category || null, portfolio, signal, sessionId),
    retry: false,
    refetchInterval: 300000,
    staleTime: 0,
    gcTime: 0,
  });
  const savedUrls = new Set(state.jobs.map((j) => canonical(j.vacancy.url)));
  // Portfolio results already respect the profile city and its remote exception.
  const profileCity = portfolio ? state.profile?.city : "";
  const jobs = filterJobs(
    data?.jobs ?? [],
    profileCity ? { ...filters, city: "" } : filters,
    savedUrls,
  );
  const emptyProfile = portfolio && data?.feeds.length === 0;
  return (
    <section className="discover">
      <div className="row spread">
        <h1>{t("Discover")}</h1>
        <div className="row">
          <button
            disabled={busy || unchanged}
            onClick={() => run("preferences", { preferences })}
          >
            {t(unchanged ? "Filters saved" : "Save filters")}
          </button>
          {["By category", "My portfolio"].map((label, i) => (
            <button
              key={label}
              aria-pressed={portfolio === !!i}
              className={portfolio === !!i ? "primary" : ""}
              onClick={() => mode(!!i)}
            >
              {i === 1 && <Radar size={17} />}
              {t(label)}
            </button>
          ))}
          <Hint path="/discover" />
        </div>
      </div>
      <div className="finder">
        <FilterPanel
          filters={filters}
          profileCity={profileCity}
          set={set}
          portfolio={portfolio}
          category={category}
          choose={portfolio ? setPortfolioCategory : setManualCategory}
          categories={categories ?? data?.categories ?? [category || "AI/ML"]}
          jobs={data?.jobs ?? []}
          total={jobs.length}
        />
        <div className="listings" id="results">
          <div className="row spread">
            <strong aria-live="polite">
              {isFetching
                ? t("Searching…")
                : jobs.length +
                  " / " +
                  (data?.jobs.length ?? 0) +
                  " " +
                  t("Vacancies")}
            </strong>
            <button disabled={isFetching} onClick={() => refetch()}>
              <RefreshCw size={15} />
              {t("Refresh")}
            </button>
          </div>
          <small>{t("Recent listings · refreshed every 5 minutes")}</small>
          {profileCity && (
            <p>
              <Link to="/profile">
                {t("Preferred city")} · {profileCity}
              </Link>
              {state.profile?.include_remote && " + " + t("Remote")}
            </p>
          )}
          {filters.years === 0 || (portfolio && profileYears === 0) ? (
            <p>
              {t(
                "Entry-level roles only. Jobs requiring experience are hidden.",
              )}
            </p>
          ) : portfolio && profileYears != null ? (
            <p>
              {t("Profile experience limit")} · {profileYears} {t("years")}
            </p>
          ) : null}
          {portfolio && (
            <div className="panel signals">
              <strong>{t("Local skill matches")}</strong>
              {emptyProfile ? (
                <p>
                  {t("Add a résumé or import GitHub projects to find matches.")}{" "}
                  <Link to="/library">{t("Library")} ↗</Link>
                </p>
              ) : (
                Object.entries(data?.profile ?? {}).map(([key, list]) => (
                  <small key={key}>
                    {key === "github"
                      ? "GitHub"
                      : t(key === "manual" ? "Profile" : "Résumé")}{" "}
                    · {list.join(", ") || "—"}
                  </small>
                ))
              )}
            </div>
          )}
          <div className="row feeds">
            {data?.feeds.map((f) => (
              <a
                key={f.url}
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className={f.available ? "" : "unavailable"}
              >
                {f.source} / {f.category} {!f.available && t("Unavailable")} ↗
              </a>
            ))}
          </div>
          {isError && <p role="alert">{t("Search failed. Please retry.")}</p>}
          {data && !emptyProfile && !jobs.length && !isFetching && (
            <p>{t("No results. Try another category or reset filters.")}</p>
          )}
          {jobs.map((j) => {
            const saved = state.jobs.find(
              (x) => canonical(x.vacancy.url) === canonical(j.url),
            );
            return (
              <article className="panel listing" key={j.url}>
                <div className="row spread">
                  <small>
                    <b>{j.source}</b> / {j.date}
                  </small>
                  <span>{j.salary || t("Salary undisclosed")}</span>
                </div>
                <h2>
                  <a target="_blank" rel="noreferrer" href={j.url}>
                    {j.title} <ArrowUpRight size={18} />
                  </a>
                </h2>
                <div>
                  {[
                    j.company,
                    j.location,
                    ...j.formats.map(t),
                    ...j.employment.map(t),
                    j.english && t("English level") + " " + t(j.english),
                    j.industry,
                    j.years === null
                      ? t("Experience unspecified")
                      : j.years + " " + t("years"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
                <p>
                  {j.description.slice(0, 230)}
                  {j.description.length > 230 ? "…" : ""}
                </p>
                {j.breakdown && (
                  <details className="fit">
                    <summary>
                      {j.rank}% · {t("Match details")}
                    </summary>
                    {Object.entries(j.breakdown).map(([label, p]) => (
                      <div key={label} className="row spread">
                        <span>
                          {t(label)} · {p.weight}/
                          {Object.values(j.breakdown!).reduce(
                            (n, v) => n + v.weight,
                            0,
                          )}
                        </span>
                        <b>{p.score}%</b>
                      </div>
                    ))}
                    {!!j.gaps?.length && (
                      <p>
                        {t("Missing evidence")} · {j.gaps.join(", ")}
                      </p>
                    )}
                    <small>
                      {t(
                        "Only known criteria count. This score estimates fit, not hiring odds.",
                      )}
                    </small>
                  </details>
                )}
                <div className="row spread">
                  <div className="row">
                    {j.matches.map((skill) => (
                      <span className="tag" key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                  <button
                    data-command={"listing-" + j.url}
                    data-title={j.title + " · " + j.company}
                    disabled={busy}
                    onClick={() =>
                      saved
                        ? run("select", { job: saved.id }, "/vacancies")
                        : save(j.url)
                    }
                  >
                    {saved ? <Check size={16} /> : <Bookmark size={16} />}
                    {t(saved ? "View saved" : "Save vacancy")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
