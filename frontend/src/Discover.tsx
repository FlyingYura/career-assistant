import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bookmark,
  Check,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  ArrowUpRight,
} from "lucide-react";
import { discover } from "./api";
import { useText } from "./i18n";
import type { Props } from "./model";
import "./discover.css";

type Listing = {
  title: string;
  company: string;
  url: string;
  source: string;
  location: string;
  date: string;
  description: string;
  matches: string[];
  salary: string;
  ceiling: number | null;
  years: number | null;
  remote: boolean;
};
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
const defaults = {
  words: "",
  salary: 0,
  years: 11,
  remote: false,
  source: "",
  unknown: true,
};
const canonical = (url: string) => url?.split(/[?#]/)[0].replace(/\/$/, "");

export default function Discover({
  state,
  run,
  busy,
  save,
}: Props & { busy: boolean; save: (url: string) => Promise<boolean> }) {
  const t = useText();
  const [portfolio, mode] = useState(false);
  const [category, choose] = useState("AI/ML");
  const [filters, set] = useState(defaults);
  const { words, salary, years, remote, source, unknown } = filters;
  const { data, isFetching, isError, refetch } = useQuery<Results>({
    queryKey: ["discover", category, portfolio],
    queryFn: ({ signal }) => discover(category, portfolio, signal),
    retry: false,
    refetchInterval: 300000,
    staleTime: 0,
    gcTime: 0,
  });
  const jobs =
    data?.jobs.filter((j) => {
      if ((source && j.source !== source) || (remote && !j.remote))
        return false;
      if (salary && (j.ceiling === null ? !unknown : j.ceiling < salary))
        return false;
      if (years < 11 && (j.years === null ? !unknown : j.years > years))
        return false;
      const text = [j.title, j.company, j.location, j.description]
        .join(" ")
        .toLowerCase();
      return words
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) => text.includes(word));
    }) ?? [];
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
        <section className="panel controls">
          <div className="row spread">
            <strong>
              <SlidersHorizontal size={15} /> {t("Filters")}
            </strong>
            <button onClick={() => set(defaults)}>{t("Reset filters")}</button>
          </div>
          {!portfolio && (
            <label>
              {t("Category")}
              <select value={category} onChange={(e) => choose(e.target.value)}>
                {(data?.categories ?? [category]).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t("Keywords or city")}
            <input
              type="search"
              placeholder="Python Kyiv"
              value={words}
              onChange={(e) => set({ ...filters, words: e.target.value })}
            />
          </label>
          <label>
            {t("Source")}
            <select
              value={source}
              onChange={(e) => set({ ...filters, source: e.target.value })}
            >
              <option value="">DOU + Djinni</option>
              <option>DOU</option>
              <option>Djinni</option>
            </select>
          </label>
          <label>
            {t("My experience")}{" "}
            <b>{years === 11 ? t("Any") : years + " " + t("years")}</b>
            <input
              type="range"
              min={0}
              max={11}
              value={years}
              onChange={(e) => set({ ...filters, years: +e.target.value })}
            />
          </label>
          <label>
            {t("Salary target")} <b>{salary ? "$" + salary : t("Any")}</b>
            <input
              type="range"
              min={0}
              max={10000}
              step={250}
              value={salary}
              onChange={(e) => set({ ...filters, salary: +e.target.value })}
            />
            <small>{t("Monthly USD range reaches your target.")}</small>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={remote}
              onChange={(e) => set({ ...filters, remote: e.target.checked })}
            />
            {t("Remote only")}
          </label>
          {(years < 11 || salary > 0) && (
            <label className="check">
              <input
                type="checkbox"
                checked={unknown}
                onChange={(e) => set({ ...filters, unknown: e.target.checked })}
              />
              {t("Include missing values")}
            </label>
          )}
        </section>
        <div className="listings">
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
                    j.remote ? t("Remote") : "",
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
