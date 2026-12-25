import { Language, locale, useText } from "./i18n";
import Commands from "./Commands";
import {
  Appearance,
  Motion,
  Skeleton,
  useAppearance,
  useInteractions,
} from "./Experience";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import * as api from "./api";
import Chat from "./components/Chat.jsx";
import {
  NavLink,
  Routes,
  Route,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Terminal,
  Search,
  Plus,
  Sun,
  Moon,
  X,
  Menu,
  Settings,
  ArrowUpRight,
  LoaderCircle,
} from "lucide-react";
import { Dashboard, Applications, Vacancies } from "./Board";
import { Documents, Interview, Learning, Library } from "./Tools";
const Discover = lazy(() => import("./Discover"));
import { Profile, Suggestions } from "./Profile";
const pages = [
  "Overview",
  "Discover",
  "Vacancies",
  "Applications",
  "Documents",
  "Interview",
  "Learning",
  "Library",
  "Profile",
];
const route = (p) => (p === "Overview" ? "/" : "/" + p.toLowerCase());

const uid = () =>
  Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const WELCOME = {
  id: "welcome",
  role: "bot",
  status: "done",
  steps: [],
  text: "**Career Copilot**\n\nAsk about your active vacancy, practice an interview, or explore your project evidence.",
};
const EMPTY_STATE = {
  jobs: [],
  practice: {},
  projects: [],
  history: [],
  language: "English",
  vacancy: null,
  gap_report: null,
  letters: [],
  interview: { asked: 0, scores: [], current_question: null },
};

function initialSession() {
  let id = localStorage.getItem("cc_session");
  if (!id) {
    id = "s" + uid();
    localStorage.setItem("cc_session", id);
  }
  return id;
}

function githubAccount(user) {
  return user.providerData.find((p) => p.providerId === "github.com")?.uid;
}

export default function App({ user, logout, GithubLink }) {
  const [githubId, setGithubId] = useState(() => githubAccount(user));
  const [sessionId] = useState(initialSession);
  const [messages, setMessages] = useState([WELCOME]);
  const [appState, setAppState] = useState(EMPTY_STATE);
  const t = useText(appState.language);
  useEffect(() => {
    document.documentElement.lang = locale(appState.language);
  }, [appState.language]);
  const [status, setStatus] = useState(null);
  const [kb, setKb] = useState(null);
  const [busy, setBusy] = useState(false);
  const [panel, open] = useState("");
  const [source, setSource] = useState("");
  const [error, fail] = useState("");
  const settings = useAppearance();
  const { light, color, prefs, power } = settings;
  const [menu, toggle] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { shell, dialog } = useInteractions(
    location.pathname,
    appState.onboarded !== undefined,
    power,
    panel,
  );
  const page = location.pathname.toLowerCase().replace(/\/$/, "");
  const showVacancyControls = ![
    "/discover",
    "/applications",
    "/library",
    "/profile",
  ].includes(page);
  const showAddVacancy = !["/interview", "/learning"].includes(page);
  const job = appState.jobs.find((j) => j.id === appState.active);
  const initial = useQuery({
    queryKey: ["workspace", sessionId],
    queryFn: () => api.getState(sessionId),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    if (initial.data) {
      setAppState(initial.data);
      setMessages([
        WELCOME,
        ...initial.data.transcript.map((m) => ({
          ...m,
          id: uid(),
          steps: [],
          status: "done",
        })),
      ]);
    }
  }, [initial.data]);
  useEffect(() => {
    toggle(false);
    window.scrollTo(0, 0);
  }, [location]);
  useEffect(() => {
    const handler = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey
      ) {
        e.preventDefault();
        if (!e.repeat) {
          toggle(false);
          open((value) => (value === "commands" ? "" : "commands"));
        }
      }
      if (e.key === "Escape") {
        open("");
        if (document.querySelector("nav.shown"))
          document.querySelector(".bar .mobile")?.focus();
        toggle(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const refreshStatus = useCallback(
    () =>
      api
        .getStatus()
        .then(setStatus)
        .catch(() => setStatus(null)),
    [],
  );
  const refreshKb = useCallback(
    () =>
      api
        .getKb()
        .then(setKb)
        .catch(() => setKb(null)),
    [],
  );

  useEffect(() => {
    refreshStatus();
    refreshKb();
    const timer = setInterval(refreshStatus, 30000);
    return () => clearInterval(timer);
  }, [refreshStatus, refreshKb]);

  const send = useCallback(
    async (raw) => {
      const text = raw.trim();
      if (!text || busy) return;
      const botId = uid();
      setMessages((m) => [
        ...m,
        { id: uid(), role: "user", text },
        {
          id: botId,
          role: "bot",
          text: "",
          steps: [],
          progress: "Thinking...",
          status: "working",
        },
      ]);
      setBusy(true);
      const patch = (fn) =>
        setMessages((m) => m.map((x) => (x.id === botId ? fn(x) : x)));

      try {
        await api.streamChat(sessionId, text, (ev) => {
          if (ev.type === "tool_call") {
            patch((x) => ({
              ...x,
              steps: [
                ...x.steps,
                { id: uid(), name: ev.name, args: ev.args, done: false },
              ],
            }));
          } else if (ev.type === "progress") {
            patch((x) => ({ ...x, progress: ev.text }));
          } else if (ev.type === "tool_output") {
            patch((x) => {
              const steps = [...x.steps];
              for (let i = steps.length - 1; i >= 0; i--) {
                if (!steps[i].done && steps[i].name === ev.name) {
                  steps[i] = {
                    ...steps[i],
                    done: true,
                    output: ev.output,
                    seconds: ev.seconds,
                  };
                  break;
                }
              }
              return { ...x, steps, progress: "Thinking..." };
            });
          } else if (ev.type === "final") {
            patch((x) => ({
              ...x,
              text: ev.text || "(no answer)",
              status: "done",
              progress: "",
            }));
            setAppState(ev.state);
          } else if (ev.type === "error") {
            patch((x) => ({
              ...x,
              text: ev.message,
              status: "error",
              progress: "",
            }));
            if (ev.state) setAppState(ev.state);
          }
        });
      } catch (e) {
        patch((x) => ({
          ...x,
          text: e.message,
          status: "error",
          progress: "",
        }));
      } finally {
        patch((x) =>
          x.status === "working"
            ? {
                ...x,
                status: "error",
                text:
                  x.text || "The connection closed before an answer arrived.",
                progress: "",
              }
            : x,
        );
        setBusy(false);
        refreshStatus();
        refreshKb();
      }
    },
    [busy, sessionId, refreshStatus],
  );

  async function perform(fn) {
    if (busy) return false;
    setBusy(true);
    fail("");
    try {
      await fn();
      return true;
    } catch (e) {
      fail(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const run = (action, data = {}, to) =>
    perform(async () => {
      const state = await api.command({
        session_id: sessionId,
        action,
        ...data,
      });
      setAppState(state);
      if (["sync", "confirm"].includes(action)) refreshKb();
      if (action === "reset") setMessages([WELCOME]);
      if (to) {
        open("");
        navigate(to);
      }
    });
  const add = () => open("vacancy");
  const props = { state: appState, run, job, add };
  const refresh = (fn) =>
    perform(async () => {
      setKb(await fn());
      setAppState(await api.getState(sessionId));
    });
  const submit = (e) => {
    e.preventDefault();
    perform(async () => {
      const result = await api.loadVacancy(sessionId, source);
      setAppState(result);
      if (result.failures?.length) {
        setSource(result.failures.map((f) => f.source).join("\n---\n"));
        fail(
          result.loaded +
            " ✓ · " +
            result.failures
              .map((f) => "#" + f.index + " " + f.error)
              .join(" · "),
        );
        return;
      }
      setSource("");
      open("");
      navigate("/vacancies");
    });
  };
  return (
    <Language.Provider value={appState.language}>
      <Motion.Provider value={{ power, ascii: prefs.ascii, color }}>
        <div
          ref={shell}
          className={"shell workspace " + (light ? "light" : "")}
          data-motion={power > 0 ? "on" : "off"}
          data-contrast={prefs.contrast}
          style={{ "--accent": color, "--power": power }}
        >
          <a
            className="skip-link"
            href="#workspace"
            onClick={(e) => {
              e.preventDefault();
              shell.current.querySelector("main").focus();
            }}
          >
            {t("Skip to content")}
          </a>
          <header>
            <div className="wrap bar">
              <NavLink to="/" className="brand">
                <i>
                  <b />
                  <b />
                  <b />
                </i>
                Career Copilot
              </NavLink>
              <nav
                id="navigation"
                aria-label={t("Navigation")}
                className={menu ? "shown" : ""}
              >
                {pages.map((p) => (
                  <NavLink key={p} to={route(p)}>
                    {t(p)}
                  </NavLink>
                ))}
              </nav>
              <div className="row tight">
                <button
                  className="launcher"
                  aria-label={t("Command palette")}
                  aria-keyshortcuts="Control+k Meta+k"
                  title={t("Command palette") + " (Ctrl + K)"}
                  onClick={() => {
                    toggle(false);
                    open("commands");
                  }}
                >
                  <Search />
                  <kbd>
                    {/Mac|iPhone|iPad/.test(navigator.platform)
                      ? "⌘ K"
                      : "Ctrl K"}
                  </kbd>
                </button>
                <button
                  className="icon theme-toggle"
                  aria-label={t("Change theme")}
                  onClick={() =>
                    settings.update({ theme: light ? "dark" : "light" })
                  }
                >
                  {light ? <Moon /> : <Sun />}
                </button>
                <button
                  className="icon"
                  aria-label={t("Settings")}
                  onClick={() => open("settings")}
                >
                  <Settings />
                </button>
                <button
                  className="icon mobile"
                  aria-label={t("Menu")}
                  aria-expanded={menu}
                  aria-controls="navigation"
                  onClick={() => {
                    toggle(!menu);
                    if (!menu)
                      requestAnimationFrame(() =>
                        shell.current?.querySelector("nav a")?.focus(),
                      );
                  }}
                >
                  <Menu />
                </button>
                <button
                  className="assistant"
                  aria-label={t("Open assistant")}
                  onClick={() => open("chat")}
                >
                  <Terminal /> <span>{t("Assistant")}</span>
                </button>
              </div>
            </div>
          </header>
          <main
            id="workspace"
            tabIndex={-1}
            className="wrap content"
            key={location.pathname}
          >
            {appState.onboarded === undefined && !initial.error && <Skeleton />}
            {location.pathname !== "/" && (
              <div className="row spread context">
                <span className="mono">
                  {t("WORKSPACE /")}{" "}
                  {t(
                    pages.find((p) => route(p) === location.pathname) ||
                      "Overview",
                  ).toUpperCase()}
                </span>
                {showVacancyControls && (
                  <div className="row">
                    {job && (
                      <select
                        aria-label={t("Active vacancy")}
                        value={job.id}
                        onChange={(e) => run("select", { job: e.target.value })}
                      >
                        {appState.jobs.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.vacancy.title} · {j.vacancy.company || j.created}
                          </option>
                        ))}
                      </select>
                    )}
                    {showAddVacancy && (
                      <button className="primary" onClick={add}>
                        <Plus />
                        {t("Add vacancy")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {appState.onboarded !== undefined && (
              <Routes>
                <Route
                  path="/"
                  element={
                    <Dashboard
                      suggestions={
                        <Suggestions
                          {...props}
                          sessionId={sessionId}
                          busy={busy}
                        />
                      }
                      {...props}
                      light={light}
                      assistant={() => open("chat")}
                      chooseProjects={
                        githubId ? () => navigate("/library") : undefined
                      }
                      status={status}
                    />
                  }
                />
                <Route
                  path="/discover"
                  element={
                    <Suspense fallback={<p role="status">{t("Searching…")}</p>}>
                      <Discover
                        sessionId={sessionId}
                        {...props}
                        busy={busy}
                        save={(url) =>
                          perform(async () => {
                            const result = await api.loadVacancy(
                              sessionId,
                              url,
                            );
                            if (result.failures?.length)
                              throw new Error(result.failures[0].error);
                            setAppState(result);
                          })
                        }
                      />
                    </Suspense>
                  }
                />
                <Route path="/vacancies" element={<Vacancies {...props} />} />
                <Route
                  path="/applications"
                  element={<Applications {...props} />}
                />
                <Route path="/documents" element={<Documents {...props} />} />
                <Route path="/interview" element={<Interview {...props} />} />
                <Route path="/learning" element={<Learning {...props} />} />
                <Route
                  path="/profile"
                  element={
                    <Profile
                      {...props}
                      sessionId={sessionId}
                      kb={kb}
                      refresh={refresh}
                      githubId={githubId}
                      user={user}
                      busy={busy}
                    />
                  }
                />
                <Route
                  path="/library"
                  element={
                    <Library
                      {...props}
                      kb={kb}
                      refresh={refresh}
                      githubId={githubId}
                      key={githubId}
                    />
                  }
                />
                <Route
                  path="*"
                  element={<NavLink to="/">{t("Back to overview")}</NavLink>}
                />
              </Routes>
            )}
          </main>
          {panel && (
            <div
              className={"shade " + panel}
              onMouseDown={(e) => {
                if (e.currentTarget === e.target) open("");
              }}
            >
              <section
                key={panel}
                ref={dialog}
                className="dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="dialog-title"
              >
                <div className="row spread">
                  <h2 id="dialog-title">
                    {panel === "commands"
                      ? t("Command palette")
                      : panel === "vacancy"
                        ? t("Add vacancy")
                        : panel === "chat"
                          ? t("Copilot terminal")
                          : t("Settings")}
                  </h2>
                  <button
                    className="icon"
                    aria-label={t("Close")}
                    onClick={() => open("")}
                  >
                    <X />
                  </button>
                </div>
                {panel === "commands" && (
                  <Commands
                    open={open}
                    state={appState}
                    run={run}
                    busy={busy}
                    go={(to) => {
                      open("");
                      navigate(to);
                    }}
                  />
                )}
                {panel === "chat" && (
                  <>
                    <p>{job?.vacancy.title || "No active vacancy"}</p>
                    <Chat
                      messages={messages}
                      busy={busy}
                      status={status}
                      onSend={send}
                      onNewChat={() => run("reset")}
                    />
                  </>
                )}
                {panel === "vacancy" && (
                  <form onSubmit={submit}>
                    <p>
                      {t(
                        "Paste one or more job URLs, or separate full descriptions (80+ characters each) with --- on its own line.",
                      )}
                    </p>
                    <textarea
                      required
                      rows={9}
                      aria-label={t("Vacancy source")}
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                      placeholder={t("https://… or paste a job description")}
                    />
                    <button
                      className="primary"
                      disabled={busy || !source.trim()}
                    >
                      {source.match(/https?:\/\//g)?.length > 1 ||
                      /^---$/m.test(source)
                        ? t("Load vacancies")
                        : t("Load vacancy")}{" "}
                      <ArrowUpRight />
                    </button>
                  </form>
                )}
                {panel === "settings" && (
                  <>
                    <div className="row spread">
                      <strong>{user.email || user.displayName}</strong>
                      <button onClick={logout}>{t("Sign out")}</button>
                    </div>
                    <small>Firebase UID · {user.uid}</small>
                    <GithubLink
                      user={user}
                      t={t}
                      onLinked={(linkedUser) => {
                        setGithubId(githubAccount(linkedUser));
                        open("");
                        navigate("/library");
                      }}
                    />
                    <label>
                      {t("Interface language")}
                      <select
                        value={appState.language}
                        onChange={(e) =>
                          run("language", { text: e.target.value })
                        }
                      >
                        {[
                          "English",
                          "Ukrainian",
                          "German",
                          "Spanish",
                          "Polish",
                        ].map((l) => (
                          <option key={l} value={l}>
                            {
                              {
                                English: "English",
                                Ukrainian: "Українська",
                                German: "Deutsch",
                                Spanish: "Español",
                                Polish: "Polski",
                              }[l]
                            }
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>
                      {t(
                        "The assistant and generated documents stay in English.",
                      )}
                    </p>
                    <Appearance settings={settings} />
                    <h3>{t("Local model")}</h3>
                    <p>
                      {status?.lmstudio
                        ? status.model
                        : status?.error || t("LM Studio unavailable")}
                    </p>
                    <p>
                      {kb?.embedding} · {kb?.chunks || 0} {t("indexed chunks")}
                    </p>
                    <button
                      onClick={() => {
                        navigate("/library");
                        open("");
                      }}
                    >
                      {t("Manage knowledge base")}
                    </button>
                  </>
                )}
              </section>
            </div>
          )}
          {busy && (
            <div className="working" role="status">
              <LoaderCircle /> {t("Working…")}
            </div>
          )}
          {(error || initial.error) && (
            <div className="error" role="alert">
              {error || t("Cannot reach the API. Start the backend and retry.")}
              <button
                onClick={() => {
                  fail("");
                  if (initial.error) initial.refetch();
                }}
              >
                {error ? t("Dismiss") : t("Retry")}
              </button>
            </div>
          )}
        </div>
      </Motion.Provider>
    </Language.Provider>
  );
}
