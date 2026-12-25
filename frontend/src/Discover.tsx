import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bookmark, Check, Radar, RefreshCw, ArrowUpRight } from "lucide-react";
import { discover, discoverCategories } from "./api";
import { useText } from "./i18n";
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
}: Props & { busy: boolean; save: (url: string) => Promise<boolean> }) {
  const t = useText();
  const [portfolio, mode] = useState(false);
  const [manualCategory, setManualCategory] = useState("AI/ML");
  const [portfolioCategory, setPortfolioCategory] = useState("");
  const category = portfolio ? portfolioCategory : manualCategory;
  const { data: categories } = useQuery<string[]>({
    queryKey: ["discover-categories"],
    queryFn: discoverCategories,
    staleTime: Infinity,
  });
  const [filters, set] = useState(defaults);

  const { data, isFetching, isError, refetch } = useQuery<Results>({
    queryKey: ["discover", category, portfolio],
    queryFn: ({ signal }) => discover(category || null, portfolio, signal),
    retry: false,
    refetchInterval: 300000,
    staleTime: 0,
    gcTime: 0,
  });
  const savedUrls = new Set(state.jobs.map((j) => canonical(j.vacancy.url)));
  const jobs = filterJobs(data?.jobs ?? [], filters, savedUrls);
  const emptyProfile = portfolio && data?.feeds.length === 0;
  return (
    <section className="discover">
      <div className="row spread">
        <h1>{t("Discover")}</h1>
        <div className="row">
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
        </div>
      </div>
      <div className="finder">
        <FilterPanel
          filters={filters}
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
                    {key === "github" ? "GitHub" : t("Résumé")} ·{" "}
                    {list.join(", ") || "—"}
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
                <div className="row spread">
                  <div className="row">
                    {j.matches.map((skill) => (
                      <span className="tag" key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                  <button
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
