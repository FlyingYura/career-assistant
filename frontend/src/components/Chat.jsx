import { useText } from "../i18n";
import { useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { searchChats } from "../api";
import Markdown from "./Markdown.jsx";
import Workflow, { Memory } from "./Workflow";

import {
  Plus,
  Search,
  MessagesSquare,
  Pin,
  Pencil,
  Trash2,
  ArrowUp,
  SquareTerminal,
  ChevronRight,
  PanelLeft,
  X,
  RotateCcw,
} from "lucide-react";

function Step({ step }) {
  const t = useText();

  const args = Object.entries(step.args || {})
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(", ");
  const failed = step.output?.startsWith("ERROR");
  return (
    <details className="step" open={failed}>
      <summary>
        <span className="tag">{t("Action")}</span>
        <b>{step.name}</b>
        <span className="args">{args}</span>
        {step.done ? (
          <span className="muted small">{step.seconds}s</span>
        ) : (
          <span className="spin" />
        )}
      </summary>
      {step.done && (
        <div className="obs">
          <Markdown>{step.output}</Markdown>
        </div>
      )}
    </details>
  );
}

function Message({ message }) {
  const t = useText();

  if (message.role === "user") {
    return (
      <div className="msg user">
        <div className="bubble">{message.text}</div>
      </div>
    );
  }
  return (
    <div className="msg bot">
      {message.steps.length > 0 && (
        <div className="trace">
          {message.steps.map((s) => (
            <Step key={s.id} step={s} />
          ))}
        </div>
      )}
      {message.status === "working" && (
        <div className="progress">
          <span className="spin" />
          <span>{message.progress || "Thinking..."}</span>
        </div>
      )}
      {message.text &&
        (message.status === "error" ? (
          <div className="bubble" style={{ color: "var(--bad)" }}>
            {message.text}
          </div>
        ) : (
          <Markdown>{message.text}</Markdown>
        ))}
    </div>
  );
}

import { guides, helpFor } from "../guides";
export default function Chat({
  startTour,
  sessionId,
  messages,
  busy,
  status,
  onSend,
  showBrief,
  coaching,
  running,
  cancel,
  state,
  run,
  remove,
  draft,
  write,
  palette,
  actions,
  execute,
}) {
  const t = useText();
  const [filter, find] = useState("");
  const [memory, showMemory] = useState(false);
  const [guide, setGuide] = useState(null);
  useEffect(() => setGuide(null), [state.chat_id]);
  const [drawer, toggle] = useState(false);
  const [edit, setEdit] = useState("");
  const [name, rename] = useState("");
  const input = useRef(null),
    log = useRef(null);
  const location = useLocation();
  const id = state.chat_id;
  const chats = state.chats || [];
  const current = chats.find((c) => c.id === id);
  const job = state.jobs.find((j) => j.id === state.active);
  const active = messages.filter((m) => m.id !== "welcome");
  const [hits, setHits] = useState([]);
  useEffect(() => {
    setHits([]);
    if (!filter.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        searchChats(sessionId, filter, controller.signal)
          .then(setHits)
          .catch(() => {}),
      220,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [sessionId, filter]);
  const visible = chats.filter(
    (c) =>
      hits.includes(c.id) ||
      (c.title + " " + c.preview)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  useEffect(() => {
    setEdit("");
    toggle(false);
    if (window.matchMedia("(min-width:781px)").matches)
      input.current?.focus({ preventScroll: true });
  }, [id]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);
  useEffect(() => {
    const index = new URLSearchParams(location.search).get("message");
    if (index === null) return;
    const message = log.current?.querySelectorAll(".thread-copy article")[
      Number(index)
    ];
    if (!message) return;
    message.focus({ preventScroll: true });
    message.scrollIntoView({ block: "center" });
    message.classList.add("search-target");
    return () => message.classList.remove("search-target");
  }, [location, id]);
  const [choices, clarify] = useState([]);
  useEffect(() => clarify([]), [id, state.active]);
  function submit() {
    if (!draft.trim() || busy) return;
    if (draft.trimStart().startsWith("/")) {
      palette(draft.trimStart());
      write("");
      return;
    }
    if (
      /^(?:show (?:me )?)?(?:my )?(?:daily briefing|today.s briefing|notifications|what should i do next|what should i prioritize today|coach me)[?.!]?$/i.test(
        draft.trim(),
      )
    ) {
      showBrief();
      write("");
      return;
    }
    const request = draft
      .trim()
      .toLowerCase()
      .replace(/[?.!]+$/, "");
    if (
      /^(?:help me |please )?(?:check|review|analyze|analyse|improve|prepare|work on)(?: (?:it|this|that|me))?$/.test(
        request,
      ) ||
      (/^(?:what (?:should|can) i improve|what are my weaknesses)$/.test(
        request,
      ) &&
        !job)
    ) {
      setGuide(null);
      clarify([
        ...(job ? ["Check my fit"] : []),
        "Audit my portfolio",
        "Review mistakes",
        "Weekly review",
      ]);
      return;
    }
    const task = actions.intent(draft);
    if (
      task &&
      ["rank", "gaps"].includes(task.key) &&
      !state.jobs.some((j) => j.stage !== "Closed")
    ) {
      setGuide({
        title: "Save a vacancy first.",
        body: guides["/discover"][0][2],
        path: "/discover",
        index: 0,
      });
      return;
    }
    const answer = task ? null : helpFor(draft);
    setGuide(answer);
    if (answer) {
      write("");
      return;
    }
    if (task) {
      if (task.disabled) {
        setGuide({
          title: "Select a vacancy first.",
          body: guides["/vacancies"][1][2],
          path: "/vacancies",
          index: 0,
        });
        return;
      }
      execute(task);
    } else if (
      /^(follow[ -]up |resume for |continue learning$|weak skills$|applied today$|remote .+ jobs$|https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$)/i.test(
        draft.trim(),
      )
    ) {
      palette(draft);
    } else onSend(draft);
    write("");
  }
  function command(key) {
    const item = actions.commands.find((c) => c.id === "flow:" + key);
    return (
      item && (
        <button
          key={key}
          disabled={busy || !!item.disabled}
          onClick={() => execute(item)}
        >
          <item.Icon />
          <span>{item.title}</span>
          <ChevronRight />
        </button>
      )
    );
  }
  const controls = (
    <>
      <button
        disabled={busy}
        aria-label={t("Pin")}
        title={t("Pin")}
        aria-pressed={!!current?.pinned}
        onClick={() => run("chat_pin", { thread: id })}
      >
        <Pin />
      </button>
      <button
        disabled={busy}
        aria-label={t("Rename")}
        title={t("Rename")}
        onClick={() => {
          rename(current.title);
          setEdit("rename");
        }}
      >
        <Pencil />
      </button>
      <button
        disabled={busy}
        aria-label={t("Delete")}
        title={t("Delete")}
        onClick={() => setEdit("delete")}
      >
        <Trash2 />
      </button>
    </>
  );
  return (
    <div className="copilot-room" data-history={drawer}>
      <aside className="chat-shelf">
        <div className="room-line">
          <h2>{t("Conversations")}</h2>
          <button
            className="mobile-history"
            aria-label={t("Close")}
            onClick={() => toggle(false)}
          >
            <X />
          </button>
        </div>
        <button
          className="start-thread"
          disabled={busy}
          onClick={() => {
            find("");
            run("reset");
          }}
        >
          <Plus />
          {t("New chat")}
        </button>
        <label className="chat-search">
          <Search />
          <input
            type="search"
            placeholder={t("Search chats")}
            aria-label={t("Search chats")}
            value={filter}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <div className="thread-list">
          {visible.map((c) => (
            <button
              key={c.id}
              disabled={busy}
              aria-current={id === c.id}
              onClick={() => {
                toggle(false);
                if (c.id !== id) run("chat_open", { thread: c.id });
              }}
            >
              {c.pinned ? <Pin /> : <MessagesSquare />}
              <span>
                {c.title}
                <small>
                  {c.updated && new Date(c.updated).toLocaleDateString()}{" "}
                  {c.preview}
                </small>
              </span>
            </button>
          ))}
          {!visible.length && (
            <p>
              {t(
                filter
                  ? "No matching chats"
                  : "Your conversations will appear here.",
              )}
            </p>
          )}
        </div>
        <small
          className="model-status"
          title={status?.error || status?.embedding_note || status?.embedding}
        >
          <i data-online={!!status?.lmstudio} />
          {status?.lmstudio ? status.model : t("LM Studio offline")}
        </small>
      </aside>
      <section className="chat-stage">
        <div className="room-line chat-title">
          <button
            className="mobile-history"
            aria-label={t("Conversations")}
            onClick={() => toggle(true)}
          >
            <PanelLeft />
          </button>
          <div className="thread-title">
            <strong>{current?.title || t("New chat")}</strong>
            <small>
              {job
                ? [job.vacancy.title, job.vacancy.company]
                    .filter(Boolean)
                    .join(" · ")
                : t("No active vacancy")}
            </small>
          </div>
          <button aria-expanded={memory} onClick={() => showMemory(!memory)}>
            {t("Memory")}
          </button>
          {current && controls}
          <button
            className="mobile-history"
            aria-label={t("New chat")}
            disabled={busy}
            onClick={() => run("reset")}
          >
            <Plus />
          </button>
        </div>
        {memory && (
          <Memory
            state={state}
            run={run}
            busy={busy}
            close={() => showMemory(false)}
          />
        )}
        {edit && (
          <form
            className="room-line chat-edit"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await (edit === "delete"
                  ? remove(id)
                  : run("chat_rename", { thread: id, text: name }))
              )
                setEdit("");
            }}
          >
            {edit === "rename" ? (
              <input
                autoFocus
                required
                maxLength={100}
                aria-label={t("Rename")}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
            ) : (
              <span>{t("Delete this conversation and its memory?")}</span>
            )}
            <button
              disabled={busy || (edit === "rename" && !name.trim())}
              type="submit"
            >
              {t(edit === "rename" ? "Save" : "Delete")}
            </button>
            <button type="button" onClick={() => setEdit("")}>
              {t("Cancel")}
            </button>
          </form>
        )}
        <div className="thread-log" role="log" ref={log}>
          {!active.length ? (
            <div className="chat-intro">
              <div className="copilot-mark">
                <SquareTerminal /> Career Copilot
              </div>
              <h1>{t("What are we working on?")}</h1>
              <div className="chat-actions">
                {(job
                  ? ["pipeline", "package", "prep", "rank"]
                  : ["pipeline", "hunt", "audit", "plan"]
                ).map(command)}
              </div>
              <p className="pipeline-hint">
                {t(
                  "Compare up to 3 new roles, tailor your résumé and prepare interview questions.",
                )}
              </p>
              {coaching && (
                <button className="coach-prompt" onClick={showBrief}>
                  <small>
                    {t("Up next")} · {t(coaching.label)}
                  </small>
                  <strong>{coaching.title}</strong>
                  <ChevronRight />
                </button>
              )}
            </div>
          ) : (
            <div className="thread-copy">
              {active.map((m, i) => (
                <article key={m.flow?.id || m.id} tabIndex={-1}>
                  {m.role === "bot" && (
                    <small className="bot-label">
                      <SquareTerminal /> Career Copilot
                    </small>
                  )}
                  {m.flow ? (
                    <Workflow
                      flow={m.flow}
                      state={state}
                      run={run}
                      actions={actions}
                      busy={busy}
                      running={running}
                      cancel={cancel}
                    />
                  ) : (
                    <Message message={m} />
                  )}
                  {m.status === "error" && (
                    <button
                      disabled={busy}
                      onClick={() => write(active[i - 1]?.text || "")}
                    >
                      <RotateCcw />
                      {t("Retry")}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
        {!!choices.length && (
          <aside className="chat-guide" role="status">
            <strong>{t("What would you like to review?")}</strong>
            <div className="row">
              {choices.map((label) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => {
                    clarify([]);
                    write("");
                    execute(actions.intent(label));
                  }}
                >
                  {t(label)}
                </button>
              ))}
              <button onClick={() => clarify([])}>{t("Close")}</button>
            </div>
          </aside>
        )}
        {guide && (
          <aside className="chat-guide" role="status">
            <strong>{t(guide.title)}</strong>
            <p>{t(guide.body)}</p>
            <div className="row">
              <button onClick={() => startTour(guide.path, guide.index)}>
                {t("Show me how")} →
              </button>
              <button onClick={() => setGuide(null)}>{t("Close")}</button>
            </div>
          </aside>
        )}
        <div className="chat-write">
          <textarea
            ref={input}
            rows={3}
            maxLength={20000}
            value={draft}
            onChange={(e) => {
              clarify([]);
              setGuide(null);
              write(e.target.value);
            }}
            aria-label={t("Ask Copilot")}
            placeholder={t("Ask anything, or paste a vacancy link...")}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submit();
              }
            }}
          />
          <div className="room-line">
            <button onClick={showBrief}>{t("Daily briefing")}</button>
            <button
              disabled={busy}
              onClick={() =>
                write(
                  job
                    ? "Which skills and projects from my portfolio best match this role?"
                    : "What are my strongest skills and projects?",
                )
              }
            >
              {t("My strengths")}
            </button>
            <button
              className="primary"
              disabled={busy || !draft.trim()}
              aria-label={t("Send")}
              onClick={submit}
            >
              <ArrowUp />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
