import { Language, locale, useText } from "./i18n";
import { Account } from "./Account";
import { Starter, GettingStarted } from "./Starter";
import { HelpCenter, introduction, Tour } from "./Guidance";
import Commands from "./Commands";
import { Briefing, InboxButton, Inbox, useBriefing } from "./Briefing";
import { registry } from "./actions";
import "./copilot.css";
import "./workflows.css";
import {
  Appearance,
  Motion,
  Skeleton,
  useAppearance,
  useInteractions,
} from "./Experience";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useRef,
} from "react";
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
  X,
  Menu,
  ArrowUpRight,
  LoaderCircle,
} from "lucide-react";
import { Dashboard, Applications, Vacancies } from "./Board";
import { Documents, Interview, Learning, Library } from "./Tools";
const Discover = lazy(() => import("./Discover"));
import { Profile, Suggestions } from "./Profile";
const pages = [
  "Discover",
  "Vacancies",
  "Applications",
  "Documents",
  "Interview",
  "Learning",
  "Library",
];
const route = (p) => "/" + p.toLowerCase();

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
  const feed = useBriefing(sessionId, user.uid, appState);
  const showBrief = () => {
    toggle(false);
    open("briefing");
  };
  const t = useText(appState.language);
  useEffect(() => {
    document.documentElement.lang = locale(appState.language);
  }, [appState.language]);
  const [status, setStatus] = useState(null);
  const [kb, setKb] = useState(null);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState("");
  const [seed, setSeed] = useState("");
  const [selection, setSelection] = useState("");
  const [running, runningId] = useState("");
  const stop = useRef(false);
  function capture() {
    const el = document.activeElement;
    setSelection(
      (el?.tagName === "TEXTAREA"
        ? el.value.slice(el.selectionStart, el.selectionEnd)
        : window.getSelection()?.toString() || ""
      )
        .trim()
        .slice(0, 4000),
    );
  }
  const [drafts, setDrafts] = useState({});
  const thread = appState.chat_id || sessionId;
  const draft = drafts[thread] || "";
  const writeDraft = (text) =>
    setDrafts((prev) => ({ ...prev, [thread]: text }));
  const palette = (value = "") => {
    capture();
    setSeed(value);
    setPanel("commands");
  };
  function open(value) {
    if (value === "chat") {
      setPanel("");
      navigate("/assistant");
    } else if (value === "commands") palette();
    else setPanel(value);
  }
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
  const [tour, showTour] = useState(null);
  function startTour(path, index = 0) {
    moveTour({ path, index });
  }
  function moveTour(next) {
    if (next.path === "search") palette();
    else {
      open("");
      if (next.path !== (page || "/"))
        navigate(next.path, { replace: next.stop != null });
    }
    showTour(next);
  }
  function closeTour() {
    showTour(null);
    if (tour.stop != null) {
      open("");
      navigate("/", { replace: true });
      window.scrollTo(0, 0);
    }
  }
  const starter = page === "/start";
  const showVacancyControls = ![
    "/start",
    "/discover",
    "/assistant",
    "/applications",
    "/library",
    "/profile",
  ].includes(page);
  const showAddVacancy = !["/interview", "/learning"].includes(page);
  const job = appState.jobs.find((j) => j.id === appState.active);
  // Record identifiers only. Resolve names and previews from the signed-in workspace.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const key = "cc.commands." + user.uid;
    function remember(id) {
      if (!id) return;
      try {
        const prefs = JSON.parse(localStorage.getItem(key)) || {};
        prefs.recent = [
          id,
          ...(prefs.recent || []).filter((x) => x !== id),
        ].slice(0, 8);
        localStorage.setItem(key, JSON.stringify(prefs));
      } catch {}
    }
    if (page === "/vacancies" && job) remember("job:" + job.id);
    if (page === "/assistant" && appState.chats?.some((c) => c.id === thread))
      remember("chat:" + thread);
    if (page === "/documents") {
      if (params.has("letter")) remember("letter:" + params.get("letter"));
      else if (params.has("source")) remember("doc:source");
      else if (params.get("view") !== "letters")
        remember(
          "doc:" + (!job || params.get("view") === "general" ? "base" : job.id),
        );
    }
    if (page === "/library") {
      const opened = (e) => {
        if (e.target.open && e.target.id?.startsWith("repo-"))
          remember("repo:" + e.target.id.slice(5));
      };
      document.addEventListener("toggle", opened, true);
      return () => document.removeEventListener("toggle", opened, true);
    }
  }, [
    page,
    location.search,
    job?.id,
    thread,
    user.uid,
    appState.chats?.length,
  ]);
  const initial = useQuery({
    queryKey: ["workspace", sessionId],
    queryFn: () => api.getState(sessionId),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    if (initial.data) {
      setAppState(initial.data);
      restoreMessages(initial.data);
      if (!initial.data.onboarded && initial.data.guidance?.step)
        navigate("/start", { replace: true });
    }
  }, [initial.data]);
  useEffect(() => {
    toggle(false);
    window.scrollTo(0, 0);
  }, [location]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const view = params.get("view");
    const target = params.has("repo")
      ? "repo-" + params.get("repo")
      : params.has("letter")
        ? "letter-" + params.get("letter")
        : view;
    if (
      target &&
      (target !== view || ["history", "compare", "stats"].includes(target))
    ) {
      const frame = requestAnimationFrame(() =>
        document.getElementById(target)?.scrollIntoView({ block: "center" }),
      );
      return () => cancelAnimationFrame(frame);
    }
  }, [location, appState.onboarded]);
  useEffect(() => {
    const handler = (e) => {
      if (
        document.querySelector(".tour-card[open], .listing-preview[open]") ||
        (window.location.hash.startsWith("#/start") && e.key !== "Escape")
      )
        return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !e.altKey
      ) {
        e.preventDefault();
        if (!e.repeat) {
          toggle(false);
          capture();
          setSeed("");
          setPanel((value) => (value === "commands" ? "" : "commands"));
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
        await api.streamChat(
          sessionId,
          text,
          (ev) => {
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
          },
          thread,
        );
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
    [busy, sessionId, refreshStatus, thread],
  );

  const [notice, notify] = useState(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(null), notice.undo ? 10000 : 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function perform(fn) {
    if (busy) return false;
    notify(null);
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
      if (action === "update") {
        const old = appState.jobs.find((j) => j.id === data.job);
        if (old && data.stage && old.stage !== data.stage) {
          notify({
            text: old.vacancy.title + " → " + t(data.stage),
            undo: {
              job: old.id,
              stage: old.stage,
              applied: old.applied || null,
            },
          });
        } else notify({ text: t("Changes saved") });
      } else if (["preferences", "profile", "confirm"].includes(action))
        notify({ text: t("Changes saved") });
      if (["sync", "confirm"].includes(action)) refreshKb();
      if (["reset", "chat_open", "accept", "cancel_flow"].includes(action))
        restoreMessages(state);
      if (
        action === "guidance" &&
        data.guidance.finished &&
        !appState.onboarded &&
        to === "/"
      ) {
        moveTour({ ...introduction[0], stop: 0 });
      } else if (to) {
        open("");
        navigate(to);
      }
    });
  function restoreMessages(state) {
    setMessages([
      WELCOME,
      ...state.transcript.map((m) => ({
        ...m,
        id: uid(),
        steps: [],
        status: "done",
      })),
    ]);
  }
  const deleteChat = (id) =>
    perform(async () => {
      const state = await api.deleteChat(sessionId, id);
      setAppState(state);
      if (thread === id) restoreMessages(state);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    });
  function workflow(kind, text, job, resume, previous) {
    return perform(async () => {
      stop.current = false;
      navigate("/assistant");
      let flow = resume;
      const step = async (action) => {
        const state = await api.command({
          session_id: sessionId,
          thread,
          action,
          topic: kind,
          text,
          job,
          flow_id: flow?.id ?? previous,
          step: flow?.step,
        });
        setAppState(state);
        restoreMessages(state);
        flow = flow
          ? state.transcript.find((m) => m.flow?.id === flow.id).flow
          : state.transcript.at(-1).flow;
      };
      try {
        if (!flow) await step("flow");
        runningId(flow.id);
        while (flow.step < flow.steps.length && !stop.current)
          await step("advance");
        if (stop.current && flow.step < flow.steps.length)
          await step("cancel_flow");
      } finally {
        runningId("");
      }
    });
  }
  const actions = registry({
    selection,
    workflow,
    captureUrl: (url) =>
      perform(async () => {
        const result = await api.loadVacancy(sessionId, url);
        if (result.failures?.length) throw new Error(result.failures[0].error);
        setAppState(result);
      }),
    state: appState,
    run,
    open,
    go: navigate,
    startTour,
    page,
    palette,
    t,
    theme: (value) => settings.update({ theme: value }),
    ask: (text) => {
      if (text) writeDraft(draft ? draft + "\n" + text : text);
      navigate("/assistant");
    },
  });
  const execute = (item) => {
    if (!item || item.disabled || busy) return;
    open("");
    return item.execute();
  };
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
      notify({ text: t("Changes saved") });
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
          data-mono={prefs.mono}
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
          {!starter && (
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
                    aria-label={
                      t("Universal search") + " · " + t("Command palette")
                    }
                    aria-keyshortcuts="Control+k Meta+k"
                    title={t("Universal search") + " (Ctrl + K)"}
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
                    title={t("Open assistant")}
                    aria-label={t("Open assistant")}
                    onClick={() => open("chat")}
                  >
                    <Terminal /> <span>{t("Assistant")}</span>
                  </button>
                  <InboxButton show={showBrief} feed={feed} />
                  <Account
                    user={user}
                    profile={appState.profile}
                    logout={logout}
                    open={open}
                    panel={panel}
                    closeNav={() => toggle(false)}
                  />
                </div>
              </div>
            </header>
          )}
          <main
            id="workspace"
            tabIndex={-1}
            className={"wrap content" + (page ? " inner-page" : "")}
            key={location.pathname}
          >
            {appState.onboarded === undefined && !initial.error && <Skeleton />}
            {location.pathname !== "/" &&
              showVacancyControls &&
              (job || showAddVacancy) && (
                <div className="context">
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
                </div>
              )}
            {appState.onboarded !== undefined && (
              <Routes>
                <Route
                  path="/start"
                  element={
                    <Starter
                      {...props}
                      user={user}
                      light={light}
                      kb={kb}
                      refresh={refresh}
                      githubId={githubId}
                      busy={busy}
                      account={
                        <Account
                          user={user}
                          profile={appState.profile}
                          open={open}
                          logout={logout}
                          panel={panel}
                          closeNav={() => toggle(false)}
                        />
                      }
                    />
                  }
                />
                <Route
                  path="/"
                  element={
                    <Dashboard
                      briefing={
                        <>
                          <GettingStarted {...props} kb={kb} busy={busy} />
                          <Briefing feed={feed} show={showBrief} />
                        </>
                      }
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
                        key={location.search}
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
                            notify({ text: t("Vacancy saved") });
                          })
                        }
                      />
                    </Suspense>
                  }
                />
                <Route
                  path="/assistant"
                  element={
                    <Chat
                      coaching={feed.data?.items[0]}
                      showBrief={showBrief}
                      startTour={startTour}
                      sessionId={sessionId}
                      messages={messages}
                      busy={busy}
                      status={status}
                      onSend={send}
                      running={running}
                      cancel={() => {
                        stop.current = true;
                      }}
                      state={appState}
                      run={run}
                      remove={deleteChat}
                      draft={draft}
                      write={writeDraft}
                      palette={palette}
                      actions={actions}
                      execute={execute}
                    />
                  }
                />
                <Route
                  path="/vacancies"
                  element={
                    <Vacancies
                      {...props}
                      match={() =>
                        execute(actions.commands.find((c) => c.id === "match"))
                      }
                    />
                  }
                />
                <Route
                  path="/applications"
                  element={<Applications key={location.search} {...props} />}
                />
                <Route path="/documents" element={<Documents {...props} />} />
                <Route
                  path="/interview"
                  element={<Interview key={location.key} {...props} />}
                />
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
                      ? t("Universal search")
                      : panel === "briefing"
                        ? t("Notifications")
                        : panel === "vacancy"
                          ? t("Add vacancy")
                          : panel === "personalization"
                            ? t("Personalization")
                            : panel === "help"
                              ? t("Help")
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
                {panel === "briefing" && (
                  <Inbox
                    feed={feed}
                    state={appState}
                    actions={actions}
                    run={run}
                    go={navigate}
                    close={() => open("")}
                    busy={busy}
                  />
                )}
                {panel === "commands" && (
                  <Commands
                    key={seed}
                    sessionId={sessionId}
                    seed={seed}
                    actions={actions}
                    execute={execute}
                    busy={busy}
                    userId={user.uid}
                    palette={palette}
                  />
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
                {panel === "personalization" && (
                  <Appearance settings={settings} />
                )}
                {panel === "help" && (
                  <HelpCenter
                    {...props}
                    start={startTour}
                    open={open}
                    busy={busy}
                  />
                )}
                {panel === "settings" && (
                  <>
                    <h3>{t("Account")}</h3>
                    <p>{user.email || user.displayName}</p>
                    <details className="account-uid">
                      <summary>Firebase UID</summary>
                      <small>{user.uid}</small>
                    </details>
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
          {tour &&
            (tour.path === "search"
              ? panel === "commands"
              : tour.path === (page || "/")) && (
              <Tour tour={tour} move={moveTour} close={closeTour} />
            )}
          {busy &&
            !(
              page === "/assistant" &&
              messages.some((m) => m.status === "working")
            ) && (
              <div className="working" role="status">
                <LoaderCircle /> {t("Working…")}
              </div>
            )}
          {notice && !busy && !error && (
            <div className="save-notice" role="status">
              <span>✓ {notice.text}</span>
              {notice.undo && (
                <button
                  onClick={() =>
                    perform(async () => {
                      setAppState(
                        await api.command({
                          session_id: sessionId,
                          action: "update",
                          ...notice.undo,
                        }),
                      );
                      notify({ text: t("Changes saved") });
                    })
                  }
                >
                  {t("Undo")}
                </button>
              )}
              <button aria-label={t("Dismiss")} onClick={() => notify(null)}>
                ×
              </button>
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
