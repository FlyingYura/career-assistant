import { useState, useEffect, useRef } from "react";
import { useText } from "./i18n";
import {
  Radar,
  FileText,
  Mic,
  FolderGit2,
  Columns3,
  Settings,
  Palette,
  BookOpen,
  UserRound,
  LayoutDashboard,
  BriefcaseBusiness,
  Terminal,
  Plus,
  CornerDownLeft,
  Search,
} from "lucide-react";

export default function Commands({ go, state, run, busy, open }) {
  const t = useText();
  const [text, search] = useState("");
  const [index, highlight] = useState(0);
  const list = useRef(null);
  const entries = [
    ["discover", "Find vacancies", Radar, "/discover"],
    ["resume", "Résumé editor", FileText, "/documents"],
    [
      "interview",
      state.interview?.current_question ? "Mock interview" : "Start interview",
      Mic,
      () => {
        go("/interview");
        if (!state.interview?.current_question && !busy)
          run("question", { adaptive: true });
      },
    ],
    ["github", "Manage repositories", FolderGit2, "/library"],
    ["applications", "Application tracker", Columns3, "/applications"],
    ["settings", "Settings", Settings, () => open("settings")],
    ["appearance", "Personalization", Palette, () => open("personalization")],
    ["learning", "Learning roadmap", BookOpen, "/learning"],
    ["profile", "Profile", UserRound, "/profile"],
    ["vacancies", "Vacancies", BriefcaseBusiness, "/vacancies"],
    ["add", "Add vacancy", Plus, () => open("vacancy")],
    ["chat", "Ask Copilot", Terminal, () => open("chat")],
    ["overview", "Career dashboard", LayoutDashboard, "/"],
    ...state.jobs.map((job) => [
      "job",
      job.vacancy.title + " · " + (job.vacancy.company || job.stage),
      BriefcaseBusiness,
      () => {
        if (!busy) {
          open("");
          run("select", { job: job.id }, "/vacancies");
        }
      },
      job.id,
    ]),
  ];
  const needle = text.trim().toLowerCase().replace(/^\//, "");
  const matches = entries.filter(([key, label, , action, id]) =>
    [key, label, id ? "" : t(label), typeof action === "string" ? action : ""]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
  const selected = Math.min(index, matches.length - 1);
  function choose(i) {
    const action = matches[i]?.[3];
    if (typeof action === "string") go(action);
    else action?.();
  }
  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected, text]);
  return (
    <>
      <div className="query-line">
        <Search />
        <input
          type="text"
          autoComplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={
            selected >= 0 ? "command-" + selected : undefined
          }
          placeholder={t("Search commands or roles")}
          aria-label={t("Search commands or roles")}
          value={text}
          onChange={(e) => {
            search(e.target.value);
            highlight(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !matches.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              choose(selected);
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
      <div
        className="command-list"
        id="command-list"
        ref={list}
        role="listbox"
        aria-label={t("Commands")}
      >
        {matches.map(([key, label, Icon, , id], i) => (
          <div
            key={id || key}
            role="option"
            id={"command-" + i}
            aria-selected={i === selected}
            onClick={() => choose(i)}
          >
            <Icon />
            <span>/{key}</span>
            <strong>{id ? label : t(label)}</strong>
            {i === selected && <CornerDownLeft />}
          </div>
        ))}
      </div>
      {!matches.length && <p role="status">{t("No matching commands")}</p>}
      <small className="command-help">
        ↑ ↓ {t("Navigate")} · Enter {t("Select")} · Esc {t("Close")}
      </small>
    </>
  );
}
