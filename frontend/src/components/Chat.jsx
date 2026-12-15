import { useText } from "../i18n";
import { useEffect, useRef, useState } from "react";
import Markdown from "./Markdown.jsx";

const QUICK = [
  ["Check my match", "Run the skill gap check for this vacancy."],
  ["Write cover letter", "Write and save a cover letter for this vacancy."],
  ["Learning plan", "Build a learning plan for my gaps and weak answers."],
  [
    "Mock interview",
    "Start a mock interview. Focus on my weak spots for this vacancy.",
  ],
  ["My strengths", "What are my strongest skills and projects?"],
];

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

export default function Chat({ messages, busy, status, onSend, onNewChat }) {
  const t = useText();

  const [draft, setDraft] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const submit = () => {
    if (!draft.trim() || busy) return;
    onSend(draft);
    setDraft("");
  };

  const pills = status
    ? [
        {
          ok: status.lmstudio ? "ok" : "bad",
          text: status.lmstudio ? status.model : t("LM Studio offline"),
        },
        {
          ok: status.embedding?.includes("fallback") ? "warn" : "ok",
          text: status.embedding,
        },
        { text: `${status.chunks} chunks` },
      ]
    : [{ ok: "bad", text: t("backend not reachable") }];

  return (
    <main className="main">
      <div className="top">
        <div
          className="pills"
          title={status?.error || status?.embedding_note || ""}
        >
          {pills.map((p, i) => (
            <span className="pill" key={i}>
              {p.ok && <span className={`dot ${p.ok}`} />}
              {p.text}
            </span>
          ))}
        </div>
        <button className="btn ghost small" onClick={onNewChat}>
          {t("New chat")}
        </button>
      </div>

      <div className="chat">
        {messages.map((m) => (
          <Message key={m.id} message={m} />
        ))}
        <div ref={endRef} />
      </div>

      <div className="composer">
        <div className="inner">
          <div className="quick">
            {QUICK.map(([label, text]) => (
              <button key={label} disabled={busy} onClick={() => onSend(text)}>
                {t(label)}
              </button>
            ))}
          </div>
          <div className="input">
            <textarea
              rows={1}
              value={draft}
              placeholder={t("Ask anything, or paste a vacancy link...")}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
            />
            <button
              className="btn"
              disabled={busy || !draft.trim()}
              onClick={submit}
            >
              {t("Send")}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
