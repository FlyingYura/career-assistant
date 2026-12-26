import { useState, useEffect, useRef } from "react";
import { useText } from "./i18n";
import { Search, CornerDownLeft, Star } from "lucide-react";
import { sections, useWorkspaceSearch } from "./workspaceSearch";
import "./search.css";
export default function Commands({
  seed,
  actions,
  execute,
  busy,
  userId,
  sessionId,
}) {
  const t = useText();
  const [text, search] = useState(seed);
  const [index, highlight] = useState(0);
  const [scope, filter] = useState("All");
  const field = useRef(null),
    list = useRef(null);
  const key = "cc.commands." + userId;
  const [prefs, save] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  });
  const { stars = [], recent = [], shortcuts = {} } = prefs;
  const { matches, loading, failed } = useWorkspaceSearch(
    actions,
    text,
    scope,
    sessionId,
    recent,
    stars,
  );
  const isCommand = (entry) =>
    actions.commands.some(
      (c) => c.id === entry?.id && c.execute === entry.execute,
    );
  const selected = Math.min(index, matches.length - 1);
  const item = matches[selected];
  const fixed = isCommand(item);
  function update(patch) {
    const next = { ...prefs, ...patch };
    save(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  function change(value) {
    search(value);
    highlight(0);
    field.current?.focus();
  }
  function star() {
    if (!fixed) return;
    update({
      stars: stars.includes(item.id)
        ? stars.filter((id) => id !== item.id)
        : [item.id, ...stars],
    });
    highlight(0);
    field.current.focus();
  }
  function choose(entry) {
    if (!entry || busy || entry.disabled) return;
    if (isCommand(entry) || entry.group)
      update({
        recent: [entry.id, ...recent.filter((id) => id !== entry.id)].slice(
          0,
          6,
        ),
      });
    if (
      isCommand(entry) &&
      [
        "interview",
        "learn",
        "theme",
        "remind",
        "topic",
        "note",
        "stage",
      ].includes(entry.id)
    ) {
      change("/" + entry.key + " ");
      return;
    }
    if (entry.id.startsWith("mode:")) {
      change(entry.detail + " ");
      return;
    }
    execute(entry);
  }
  useEffect(() => {
    field.current.focus();
  }, []);
  useEffect(() => {
    list.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [selected, text, scope]);
  return (
    <>
      <div className="query-line">
        <Search />
        <input
          type="text"
          ref={field}
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={
            selected >= 0 ? "command-" + selected : undefined
          }
          placeholder={t("Search your workspace")}
          aria-label={
            t("Universal search") + " · " + t("Search commands or roles")
          }
          value={text}
          onChange={(e) => {
            search(e.target.value);
            highlight(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !matches.length) return;
            if (e.key === "Tab" && !e.shiftKey && item?.buttons?.length) {
              e.preventDefault();
              document.querySelector(".command-preview button")?.focus();
            }
            if (e.key === "Enter") {
              e.preventDefault();
              choose(item);
            }
            if (e.altKey && e.key.toLowerCase() === "f") {
              e.preventDefault();
              star();
            }
            if (e.altKey && shortcuts[e.key]) {
              e.preventDefault();
              choose(actions.commands.find((c) => c.id === shortcuts[e.key]));
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              highlight(
                (selected + (e.key === "ArrowDown" ? 1 : -1) + matches.length) %
                  matches.length,
              );
            }
          }}
        />
      </div>
      <div className="command-filters">
        {sections.map((label) => (
          <button
            key={label}
            aria-pressed={
              (/^\s*@/.test(text)
                ? "Vacancies"
                : /^\s*[/?#>]/.test(text)
                  ? "Actions"
                  : scope) === label
            }
            onClick={() => {
              filter(label);
              change(text.replace(/^\s*[@/?#>]/, ""));
            }}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <div className={item?.preview ? "command-split" : ""}>
        <div
          className="command-list"
          id="command-list"
          ref={list}
          role="listbox"
          aria-label={t("Search results")}
        >
          {matches.map((entry, i) => (
            <div
              key={entry.id}
              data-group={
                i === 0 ||
                (entry.heading || entry.group) !==
                  (matches[i - 1].heading || matches[i - 1].group)
                  ? t(entry.heading || entry.group || "Actions")
                  : undefined
              }
              role="option"
              id={"command-" + i}
              aria-selected={i === selected}
              aria-disabled={!!entry.disabled || busy}
              onPointerMove={(e) => {
                if (e.pointerType === "mouse" && (e.movementX || e.movementY))
                  highlight(i);
              }}
              onClick={() => choose(entry)}
            >
              <entry.Icon />
              {!entry.group && <span>/{entry.key}</span>}
              <strong>
                {entry.title} {entry.related && <em>{t("Related")}</em>}
                {entry.detail && (
                  <small>{entry.disabled || entry.detail}</small>
                )}
              </strong>
              {stars.includes(entry.id) ? (
                <Star />
              ) : i === selected ? (
                <CornerDownLeft />
              ) : null}
            </div>
          ))}
        </div>
        {item?.preview && (
          <aside key={item.id} className="command-preview">
            <small>{item.group ? t(item.group) : "/" + item.key}</small>
            <h3>{item.title}</h3>
            {item.preview.filter(Boolean).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {item.buttons?.map((b) => (
              <button
                key={b.id}
                disabled={busy || !!b.disabled}
                onClick={() => choose(b)}
              >
                {t(b.title)}
              </button>
            ))}
          </aside>
        )}
      </div>
      {loading ? (
        <small role="status">{t("Searching…")}</small>
      ) : failed ? (
        <small role="status">{t("Showing local results only")}</small>
      ) : (
        !matches.length && <p role="status">{t("No results")}</p>
      )}
      <div className="command-foot">
        {fixed && (
          <>
            <button aria-pressed={stars.includes(item.id)} onClick={star}>
              <Star />
              {t("Favorite")}
            </button>
            <select
              aria-label={t("Shortcut")}
              value={
                Object.keys(shortcuts).find((k) => shortcuts[k] === item.id) ||
                ""
              }
              onChange={(e) => {
                const next = Object.fromEntries(
                  Object.entries(shortcuts).filter(([, v]) => v !== item.id),
                );
                if (e.target.value) next[e.target.value] = item.id;
                update({ shortcuts: next });
                field.current.focus();
              }}
            >
              <option value="">{t("Shortcut")}</option>
              {Array.from({ length: 9 }, (_, i) => (
                <option
                  key={i}
                  value={i + 1}
                  disabled={!!shortcuts[i + 1] && shortcuts[i + 1] !== item.id}
                >
                  Alt + {i + 1}
                </option>
              ))}
            </select>
          </>
        )}
        <small>
          ↑ ↓ {t("Navigate")} · Enter {t("Select")} · Esc
        </small>
      </div>
    </>
  );
}
