import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Compass,
  FileText,
  FolderGit2 as Github,
  Mic,
  BookOpen,
  Upload,
  X,
} from "lucide-react";
import Orbit from "./Orbit";
import { ProfileFields } from "./Profile";
import { Library } from "./Tools";
import { uploadKbFile } from "./api";
import { useText } from "./i18n";
import "./guidance.css";

const goals = {
  jobs: ["Find a job", Compass, ["role", "source", "save", "match", "tailor"]],
  resume: [
    "Improve my résumé",
    FileText,
    ["source", "projects", "save", "match", "tailor"],
  ],
  interview: [
    "Prepare for interviews",
    Mic,
    ["answer", "review", "plan", "study"],
  ],
  learning: ["Learn new skills", BookOpen, ["plan", "study", "answer"]],
  github: [
    "Review my GitHub portfolio",
    Github,
    ["projects", "confirm", "save", "match"],
  ],
};

export function Starter(props) {
  const { state, user, kb, run, refresh, busy, light } = props;
  const t = useText();
  const saved = state.guidance || {};
  const [step, setStep] = useState(saved.finished ? 0 : saved.step || 0);
  const [selected, select] = useState(saved.goals || []);
  const [pending, setPending] = useState(false);
  const [draft, edit] = useState({
    ...state.profile,
    name: state.profile.name || user.displayName || "",
  });
  const heading = useRef(null);
  const form = useRef(null);
  const files = kb?.files?.candidate || [];
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);
  async function move(next, skip = false, skipStep = false) {
    const finished = next === 5;
    const guidance = {
      goals: skipStep && step === 1 ? [] : selected,
      step: finished ? 0 : next,
      finished,
      dismissed: skip,
    };
    const profile = { ...draft };
    for (const key of ["salary", "years"])
      profile[key] =
        profile[key] == null || profile[key] === ""
          ? null
          : Number(profile[key]);
    if (
      await run(
        "guidance",
        {
          guidance,
          ...(!skipStep && !skip && step === 2 && form.current?.checkValidity()
            ? { profile }
            : {}),
        },
        finished ? "/" : undefined,
      )
    ) {
      if (!finished) setStep(next);
    }
  }
  const title = [
    "Welcome to Career Copilot",
    "What brings you here?",
    "What role are you looking for?",
    "Add your résumé",
    "Choose your projects",
  ][step];
  return (
    <section className="starter">
      <div className="row spread start-top">
        <strong>
          Career Copilot<span className="cursor">_</span>
        </strong>
        <div className="row">
          <button disabled={busy} onClick={() => move(5, true)}>
            {t("Skip setup")}
          </button>
          {props.account}
        </div>
      </div>
      <div className={step === 0 ? "hero start-intro" : "start-body"}>
        {!step && <Orbit light={light} />}
        <div className={!step ? "hero-copy" : ""}>
          {step > 0 && (
            <div className="start-progress">
              <small>0{step} / 04</small>
              <progress
                max="4"
                value={step}
                aria-label={t("Set up your profile")}
              />
            </div>
          )}
          <h1 ref={heading} tabIndex={-1}>
            {t(title)}
          </h1>
          {!step && (
            <>
              <p>
                {t(
                  "Find roles that fit, tailor your résumé and practice for interviews. Start with a few optional questions.",
                )}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => move(1)}
              >
                {t("Get started")} <ArrowRight />
              </button>
            </>
          )}
          {step === 1 && (
            <>
              <p>
                {t(
                  "Choose as many as you like. Your first choice sets your starting point.",
                )}
              </p>
              <div className="start-goals">
                {Object.entries(goals).map(([id, [label, Icon]]) => (
                  <button
                    key={id}
                    aria-pressed={selected.includes(id)}
                    onClick={() =>
                      select(
                        selected.includes(id)
                          ? selected.filter((x) => x !== id)
                          : [...selected, id],
                      )
                    }
                  >
                    <Icon />
                    {t(label)}
                    {selected.includes(id) && <Check />}
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <form
              id="preferences"
              ref={form}
              onSubmit={(e) => {
                e.preventDefault();
                move(3);
              }}
            >
              <p>
                {t(
                  "These preferences narrow your recommendations. Leave any field blank to keep your options open.",
                )}
              </p>
              <ProfileFields compact draft={draft} edit={edit} />
            </form>
          )}
          {step === 3 && (
            <>
              <p>{t("Upload your résumé to extract skills for matching.")}</p>
              {files.map((f) => (
                <p key={f.name}>✓ {f.name}</p>
              ))}
              <label className="start-upload">
                <Upload />
                {t("Add file")} · PDF / TXT / MD
                <input
                  type="file"
                  accept=".pdf,.txt,.md"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) refresh(() => uploadKbFile("candidate", file));
                    e.target.value = "";
                  }}
                />
              </label>
            </>
          )}
          {step === 4 && (
            <Library {...props} setup pendingSelection={setPending} />
          )}
          {step > 0 && (
            <div className="row start-actions">
              <button disabled={busy} onClick={() => move(step - 1)}>
                {t("Back")}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (step === 1) select([]);
                  move(step + 1, false, true);
                }}
              >
                {t("Skip step")}
              </button>
              <button
                className="primary"
                disabled={busy || (step === 4 && pending)}
                {...(step === 2
                  ? { type: "submit", form: "preferences" }
                  : { onClick: () => move(step + 1) })}
              >
                {t(step === 4 ? "Finish setup" : "Continue")} <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function GettingStarted({ state, kb, run, busy }) {
  const t = useText();
  const g = state.guidance || {};
  const [expanded, expand] = useState(false);
  const jobs = state.jobs;
  const today = new Date().toLocaleDateString("sv-SE");
  const open = jobs.filter((j) => !["Closed", "Offer"].includes(j.stage));
  const overdue = open.find((j) => j.reminder && j.reminder <= today);
  const upcoming = open.find((j) => j.tracking?.interview_date >= today);
  const tasks = {
    role: ["Set a target role", "/profile", state.profile.role],
    source: [
      "Upload your résumé",
      "/library",
      kb?.files?.candidate?.some(
        (f) => !["confirmed.md", "github_projects.md"].includes(f.name),
      ) || state.base_resume.resume,
    ],
    projects: ["Choose GitHub projects", "/library", state.projects.length],
    confirm: [
      "Confirm my contribution",
      "/library",
      kb?.files?.candidate?.some((f) => f.name === "confirmed.md"),
    ],
    save: ["Save a vacancy", "/discover", jobs.length],
    match: ["Check match", "/vacancies", jobs.some((j) => j.report)],
    tailor: ["Tailor résumé", "/documents", jobs.some((j) => j.resume)],
    answer: ["Start interview", "/interview", state.history.length],
    review: ["Practice another answer", "/interview", state.history.length > 1],
    plan: ["Build plan", "/learning", state.learning_plan?.length],
    study: [
      "Complete a topic",
      "/learning",
      Object.values(state.practice).some((p) => p.checks?.length === 3),
    ],
  };
  const ids = g.goals?.length ? g.goals : ["jobs"];
  const list = [...new Set(ids.flatMap((id) => goals[id][2]))].map(
    (id) => tasks[id],
  );
  const remaining = list.filter((x) => !x[2]);
  const next = overdue
    ? ["Review follow-ups", "/applications"]
    : upcoming
      ? ["Prepare for interviews", "/interview"]
      : state.history.at(-1)?.score < 6 && !tasks.plan[2]
        ? tasks.plan
        : open.some((j) => j.stage === "Applied") && !tasks.answer[2]
          ? tasks.answer
          : remaining[0];
  if (!state.onboarded || g.dismissed || !g.finished || !remaining.length)
    return null;
  return (
    <section className="first-steps">
      <div className="row spread">
        <button
          className="step-toggle"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {t("Getting started")} · {list.length - remaining.length}/
          {list.length} {expanded ? "−" : "+"}
        </button>
        <Link to={next[1]}>{t(next[0])} →</Link>
        <button
          aria-label={t("Dismiss")}
          disabled={busy}
          onClick={() =>
            run("guidance", { guidance: { ...g, dismissed: true } })
          }
        >
          <X />
        </button>
      </div>
      <progress
        max={list.length}
        value={list.length - remaining.length}
        aria-label={t("Getting started")}
      />
      {expanded &&
        list.map(([label, path, done]) => (
          <Link key={label} to={path}>
            {done ? "✓" : "○"} {t(label)}
          </Link>
        ))}
    </section>
  );
}
