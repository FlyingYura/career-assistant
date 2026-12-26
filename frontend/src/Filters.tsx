import { useId, useState, type ReactNode } from "react";
import {
  Search,
  MapPin,
  Coins,
  BriefcaseBusiness,
  SlidersHorizontal,
  ChevronDown,
  ListFilter,
  type LucideIcon,
} from "lucide-react";
import { useText } from "./i18n";
import { useMotion } from "./Experience";

export type Listing = {
  rank: number;
  breakdown?: Record<string, { score: number; weight: number }>;
  gaps?: string[];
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
  entry_level: boolean;
  remote: boolean;
  cities: string[];
  formats: string[];
  employment: string[];
  english: string;
  industry: string;
};

export const defaults = {
  position: "",
  words: "",
  company: "",
  exclude: "",
  city: "",
  formats: [] as string[],
  salary: 0,
  years: 11,
  unknown: true,
  disclosed: false,
  employment: [] as string[],
  english: [] as string[],
  industry: "",
  source: "",
  days: 0,
  hideSaved: false,
};
type Filters = typeof defaults;
export const canonical = (url: string) =>
  url?.split(/[?#]/)[0].replace(/\/$/, "");

const aliases = [
  "kyiv kiev київ киев",
  "lviv львів львов",
  "kharkiv kharkov харків харьков",
  "dnipro дніпро днепр",
  "odesa odessa одеса одесса",
  "vinnytsia vinnitsa вінниця",
  "ivano-frankivsk івано-франківськ",
  "chernivtsi чернівці",
  "ternopil тернопіль",
  "lutsk луцьк",
  "rivne рівне",
  "uzhhorod ужгород",
  "zhytomyr житомир",
  "cherkasy черкаси",
  "khmelnytskyi хмельницький",
  "zaporizhzhia запоріжжя",
  "poltava полтава",
  "mykolaiv миколаїв",
  "warsaw warszawa варшава",
  "krakow kraków краків",
  "wroclaw wrocław вроцлав",
  "prague praha прага",
].map((group) => group.split(" "));
function cityMatch(city: string, value: string) {
  const name = city.split("(")[0].trim().toLowerCase();
  return (
    name.includes(value) ||
    aliases.some(
      (group) =>
        group.includes(name) && group.some((alias) => alias.startsWith(value)),
    )
  );
}
const terms = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
const overlap = (selected: string[], values: string[]) =>
  !selected.length || selected.some((v) => values.includes(v));

export function filterJobs(jobs: Listing[], f: Filters, saved: Set<string>) {
  const city = f.city.trim().toLowerCase(),
    include = terms(f.words),
    exclude = terms(f.exclude);
  const position = f.position.trim().toLowerCase(),
    company = f.company.trim().toLowerCase();
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
  }).format(new Date());
  const since = Date.parse(today) - (f.days - 1) * 86400000;
  return jobs.filter((j) => {
    if (
      (f.source && j.source !== f.source) ||
      (f.hideSaved && saved.has(canonical(j.url)))
    )
      return false;
    if (f.days && !(Date.parse(j.date) >= since)) return false;
    if (f.disclosed && j.ceiling === null) return false;
    if (f.salary && (j.ceiling === null ? !f.unknown : j.ceiling < f.salary))
      return false;
    if (f.years === 0 && !j.entry_level) return false;
    if (f.years < 11 && (j.years === null ? !f.unknown : j.years > f.years))
      return false;
    if (city && !j.cities.some((c) => cityMatch(c, city))) return false;
    if (
      !overlap(f.formats, j.formats) ||
      !overlap(f.employment, j.employment) ||
      !overlap(f.english, [j.english])
    )
      return false;
    if (f.industry && j.industry !== f.industry) return false;
    if (
      !j.title.toLowerCase().includes(position) ||
      !j.company.toLowerCase().includes(company)
    )
      return false;
    const text = (j.title + " " + j.description).toLowerCase();
    return (
      include.every((word) => text.includes(word)) &&
      !exclude.some((word) => text.includes(word))
    );
  });
}

function Group({
  name,
  icon: Icon,
  count,
  children,
}: {
  name: string;
  icon: LucideIcon;
  count: number;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="filter-group">
      <button
        className="filter-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon size={16} />
        <span>{name}</span>
        {count > 0 && <small>{count}</small>}
        <ChevronDown size={16} />
      </button>
      <div
        id={id}
        className="filter-roll"
        ref={(node) => {
          if (node) node.inert = !open;
        }}
        aria-hidden={!open}
      >
        <div>
          <div className="filter-inner">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function FilterPanel({
  filters: f,
  profileCity,
  set,
  category,
  choose,
  categories,
  portfolio,
  jobs,
  total,
  onResults,
}: {
  filters: Filters;
  profileCity?: string;
  set: (next: Filters) => void;
  category: string;
  choose: (c: string) => void;
  categories: string[];
  portfolio: boolean;
  jobs: Listing[];
  total: number;
  onResults: () => void;
}) {
  const t = useText();
  const { power } = useMotion();
  const allowUnknown = f.years < 11 || (f.salary > 0 && !f.disclosed);
  const cityList = useId();
  const update = (patch: Partial<Filters>) => set({ ...f, ...patch });
  const group = (
    key: string,
    name: string,
    icon: LucideIcon,
    fields: (keyof Filters)[],
    children: ReactNode,
  ) => {
    const count = fields.filter((k) => {
      if (k === "city" && profileCity) return true;
      if (k === "unknown" && !allowUnknown) return false;
      return Array.isArray(f[k]) ? f[k].length > 0 : f[k] !== defaults[k];
    }).length;
    return (
      <Group key={key} name={t(name)} icon={icon} count={count}>
        {children}
      </Group>
    );
  };
  const input = (
    key: "city" | "position" | "words" | "company" | "exclude",
    name: string,
    hint: string,
  ) => (
    <label>
      {t(name)}
      <input
        type="search"
        value={f[key]}
        placeholder={hint}
        list={key === "city" ? cityList : undefined}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </label>
  );
  const check = (key: "disclosed" | "unknown" | "hideSaved", name: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={f[key]}
        onChange={(e) => update({ [key]: e.target.checked })}
      />
      {t(name)}
    </label>
  );
  const chips = (
    key: "formats" | "employment" | "english",
    name: string,
    values: string[],
  ) => (
    <fieldset>
      <legend>{t(name)}</legend>
      <div className="filter-chips">
        {values.map((v) => {
          const active = f[key].includes(v);
          return (
            <button
              key={v}
              aria-pressed={active}
              onClick={() =>
                update({
                  [key]: active
                    ? f[key].filter((value) => value !== v)
                    : [...f[key], v],
                })
              }
            >
              {t(v)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
  const industries = Array.from(
    new Set([...jobs.map((j) => j.industry), f.industry].filter(Boolean)),
  ).sort();
  return (
    <section className="panel controls" aria-label={t("Filters")}>
      <div className="row spread filter-top">
        <strong>
          <SlidersHorizontal size={15} /> {t("Filters")}
        </strong>
        <button onClick={() => set(defaults)}>{t("Reset filters")}</button>
      </div>
      <label className="filter-category">
        {t("Category")}
        <select value={category} onChange={(e) => choose(e.target.value)}>
          {portfolio && <option value="">{t("Auto · My portfolio")}</option>}
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {group(
        "search",
        "Search",
        Search,
        ["position", "words", "company", "exclude"],
        <>
          {input("position", "Position", "ML Engineer")}
          {input("words", "Keywords", "Python, PyTorch")}
          {input("company", "Company", "GitHub")}
          {input("exclude", "Exclude keywords", "Senior, Lead")}
        </>,
      )}
      {group(
        "location",
        "City & work format",
        MapPin,
        ["city", "formats"],
        <>
          {profileCity ? (
            <small>
              {t("Preferred city")} · {profileCity}
            </small>
          ) : (
            input("city", "City", "Kyiv / Київ")
          )}
          <datalist id={cityList}>
            {Array.from(new Set(jobs.flatMap((j) => j.cities)))
              .sort()
              .map((c) => (
                <option key={c} value={c} />
              ))}
          </datalist>
          {chips("formats", "Work format", ["Remote", "Hybrid", "Office"])}
        </>,
      )}
      {group(
        "pay",
        "Salary & experience",
        Coins,
        ["years", "salary", "unknown", "disclosed"],
        <>
          <label>
            {t("My experience")}{" "}
            <b>{f.years === 11 ? t("Any") : f.years + " " + t("years")}</b>
            <input
              aria-label={t("My experience")}
              type="range"
              min={0}
              max={11}
              value={f.years}
              onChange={(e) => update({ years: +e.target.value })}
            />
          </label>
          <label>
            {t("Salary target")} <b>{f.salary ? "$" + f.salary : t("Any")}</b>
            <input
              aria-label={t("Salary target")}
              type="range"
              min={0}
              max={10000}
              step={250}
              value={f.salary}
              onChange={(e) => update({ salary: +e.target.value })}
            />
            <small>{t("Monthly USD range reaches your target.")}</small>
          </label>
          {check("disclosed", "Disclosed salary")}
          {allowUnknown && check("unknown", "Include missing values")}
        </>,
      )}
      {group(
        "work",
        "Job details",
        BriefcaseBusiness,
        ["employment", "english", "industry"],
        <>
          {chips("employment", "Employment", [
            "Full-time",
            "Part-time",
            "Contract",
            "Internship",
            "Temporary",
          ])}
          {chips("english", "English level", [
            "None",
            "A1",
            "A2",
            "B1",
            "B2",
            "C1",
            "C2",
          ])}
          <label>
            {t("Industry")}
            <select
              value={f.industry}
              onChange={(e) => update({ industry: e.target.value })}
            >
              <option value="">{t("Any")}</option>
              {industries.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <small>
            {t("Only listings with matching details are included.")}
          </small>
        </>,
      )}
      {group(
        "listing",
        "Source & date",
        ListFilter,
        ["source", "days", "hideSaved"],
        <>
          <label>
            {t("Source")}
            <select
              value={f.source}
              onChange={(e) => update({ source: e.target.value })}
            >
              <option value="">DOU + Djinni</option>
              <option>DOU</option>
              <option>Djinni</option>
            </select>
          </label>
          <label>
            {t("Posted")}
            <select
              value={f.days}
              onChange={(e) => update({ days: +e.target.value })}
            >
              {[
                "Any",
                "Today",
                "Last 3 days",
                "Last 7 days",
                "Last 14 days",
              ].map((key, i) => (
                <option key={key} value={[0, 1, 3, 7, 14][i]}>
                  {t(key)}
                </option>
              ))}
            </select>
          </label>
          {check("hideSaved", "Hide saved vacancies")}
        </>,
      )}
      <button
        className="primary show-jobs"
        onClick={() => {
          onResults();
          requestAnimationFrame(() => {
            const results = document.getElementById("results");
            results?.focus({ preventScroll: true });
            results?.scrollIntoView({ behavior: power ? "smooth" : "instant" });
          });
        }}
      >
        {t("Show results")} · {total}
      </button>
    </section>
  );
}
