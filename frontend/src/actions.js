import { tracks } from "./model";
import { articles } from "./guides";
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
  MessageSquare,
  Plus,
  CalendarClock,
  Target,
  ChartLine,
  GitCompareArrows,
  Sun,
  Sparkles,
  PencilLine,
  BookMarked,
} from "lucide-react";

const normalize = (s) => s.toLowerCase().trim();
function rank(text, word) {
  const at = text.indexOf(word);
  if (at >= 0) return at === 0 ? 100 : 70 - Math.min(40, at);
  if (word.length < 3) return 0;
  let i = 0;
  for (const char of word) {
    i = text.indexOf(char, i) + 1;
    if (!i) return 0;
  }
  return 20 - Math.min(i - word.length, 19);
}
export function registry({
  state,
  run,
  go,
  open,
  ask,
  theme,
  palette,
  t,
  page,
  selection,
  workflow,
  captureUrl,
  startTour,
}) {
  const job = state.jobs.find((j) => j.id === state.active);
  const role = job?.vacancy.title;
  const missing = !job ? t("Select a vacancy first.") : "";
  const route = (path) => () => go(path);
  const act = (
    key,
    title,
    Icon,
    execute,
    detail = "",
    disabled = "",
    id = key,
  ) => ({ key, id, title, Icon, execute, detail, disabled });
  const link = (key, title, icon, path) =>
    act(key, t(title), icon, route(path), path);
  const direct = (action, data, to) => () => run(action, data, to);
  const detail = role || missing;
  const commands = [
    act("help", t("Help"), BookOpen, () => open("help")),
    ...articles.map((a) =>
      act(
        "guide-" + a.path + "-" + a.index,
        t("Help") + " · " + t(a.title),
        BookOpen,
        () => startTour(a.path, a.index),
        t(a.body),
      ),
    ),
    link("overview", "Career dashboard", LayoutDashboard, "/"),
    link("discover", "Find vacancies", Radar, "/discover"),
    link("resume", "Résumé editor", FileText, "/documents"),
    act(
      "interview",
      t("Mock interview"),
      Mic,
      () => palette("/interview "),
      t("Interview mode"),
    ),
    link("github", "Manage repositories", FolderGit2, "/library"),
    link("applications", "Application tracker", Columns3, "/applications"),
    link("learning", "Learning roadmap", BookOpen, "/learning"),
    link("profile", "Profile", UserRound, "/profile"),
    link("vacancies", "Vacancies", BriefcaseBusiness, "/vacancies"),
    act("add", t("Add vacancy"), Plus, () => open("vacancy")),
    act("chat", t("Ask Copilot"), MessageSquare, route("/assistant")),
    act("new", t("New chat"), Plus, direct("reset", {}, "/assistant")),
    act(
      "match",
      t("Check my match"),
      Target,
      direct("match", {}, "/vacancies"),
      detail,
      missing,
    ),
    act(
      "tailor",
      t("Tailor résumé"),
      PencilLine,
      direct("tailor", {}, "/documents"),
      detail,
      missing,
    ),
    act(
      "letter",
      t("Write cover letter"),
      FileText,
      direct("letter", {}, "/documents?view=letters"),
      detail,
      missing,
    ),
    link("compare", "Compare fit", GitCompareArrows, "/vacancies?view=compare"),
    link("weaknesses", "Practice by topic", ChartLine, "/interview?view=stats"),
    act(
      "learn",
      t("Optional topic"),
      BookOpen,
      () => palette("/learn "),
      "/learn SQL",
    ),
    act(
      "remind",
      t("Follow-up reminder"),
      CalendarClock,
      () => palette("/remind "),
      detail,
      missing,
    ),
    act("theme", t("Theme"), Sun, () => palette("/theme "), "/theme light"),
    act(
      "briefing",
      t("Daily briefing"),
      CalendarClock,
      () => open("briefing"),
      t("Notifications"),
    ),
    act("settings", t("Settings"), Settings, () => open("settings")),
    act("appearance", t("Personalization"), Palette, () =>
      open("personalization"),
    ),
  ];
  if (state.interview?.current_question)
    commands.unshift(
      link("resume-interview", "Mock interview", Mic, "/interview"),
    );
  const today = new Date();
  const iso = (d) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  const next = state.jobs
    .filter(
      (j) => j.stage !== "Closed" && j.tracking?.interview_date >= iso(today),
    )
    .sort((a, b) =>
      a.tracking.interview_date.localeCompare(b.tracking.interview_date),
    )[0];
  const flows = {
    package: "Prepare application",
    prep: "Prepare interview",
    hunt: "Job hunt",
    rank: "Rank vacancies",
    audit: "Portfolio audit",
    gaps: "Career gaps",
    weekly: "Weekly review",
    plan: "Two-week plan",
    weak: "Review mistakes",
    tailor: "Prepare résumé edits",
  };
  function task(kind, query = flows[kind], target = job) {
    const needs = ["package", "prep", "tailor"].includes(kind);
    return act(
      kind,
      t(flows[kind]),
      Sparkles,
      () => workflow(kind, query, target?.id),
      needs ? target?.vacancy.title || missing : t("Ask Copilot"),
      needs && !target ? missing : "",
      "flow:" + kind,
    );
  }
  commands.push(
    ...Object.keys(flows)
      .filter((k) => k !== "tailor")
      .map((k) => task(k)),
  );
  const local = [...document.querySelectorAll("main button[data-command]")]
    .filter((b) => b.offsetWidth && !b.disabled)
    .map((b) =>
      act(
        b.dataset.title ? "listing" : b.dataset.command,
        b.dataset.title || b.innerText,
        Sparkles,
        () => requestAnimationFrame(() => b.click()),
        b.dataset.title ? b.innerText : page,
        "",
        b.dataset.command,
      ),
    );
  if (selection)
    local.unshift(
      act(
        "selection",
        t("Ask Copilot"),
        MessageSquare,
        () =>
          ask(
            "Help me improve this selection from " + page + ":\n" + selection,
          ),
        selection,
      ),
    );
  if (job)
    local.push(
      act("note", t("Add note"), PencilLine, () => palette("/note "), detail),
      act(
        "stage",
        t("Update status"),
        BriefcaseBusiness,
        () => palette("/stage "),
        detail,
      ),
    );
  commands.push(
    act(
      "topic",
      t("Add topic"),
      BookOpen,
      () => palette("/topic "),
      "/topic Docker",
    ),
    ...local,
  );
  const roles = state.jobs.map((j) =>
    act(
      "job",
      j.vacancy.title + " · " + (j.vacancy.company || j.stage),
      BriefcaseBusiness,
      direct("select", { job: j.id }, "/vacancies"),
      j.stage,
      "",
      "job:" + j.id,
    ),
  );
  roles.forEach((entry, i) => {
    const j = state.jobs[i],
      v = j.vacancy;
    entry.preview = [
      v.location,
      j.stage,
      j.report?.items?.length ? j.report.score + "%" : null,
      v.requirements
        ?.slice(0, 6)
        .map((r) => r.skill)
        .join(" · "),
      j.notes,
    ].filter(Boolean);
    entry.buttons = [
      task("package", flows.package, j),
      task("prep", flows.prep, j),
      act("explain", t("Ask Copilot"), Sparkles, () =>
        ask(
          "Explain these vacancy requirements for " +
            v.title +
            " at " +
            v.company +
            ": " +
            JSON.stringify(v.requirements).slice(0, 3000),
        ),
      ),
    ];
  });
  const topics = [
    ...new Set(
      [
        ...(state.learning_plan || []).map((i) => i.topic),
        ...state.history.map((h) => h.topic),
        ...(job?.report?.items || []).map((i) => i.skill),
        ...state.projects.flatMap((p) => Object.keys(p.languages || {})),
      ].filter(Boolean),
    ),
  ];
  const learn = (name) =>
    act(
      "learn",
      t("Learning roadmap") + " · " + name,
      BookOpen,
      route("/learning?topic=" + encodeURIComponent(name)),
      t("Build plan"),
      "",
      "learn:" + name,
    );
  const skill = topics.map(learn);
  const projects = state.projects.map((p) =>
    act(
      "repo",
      p.name,
      FolderGit2,
      route("/library?repo=" + encodeURIComponent(p.url)),
      p.summary || p.url,
      "",
      "repo:" + p.url,
    ),
  );
  const chats = (state.chats || []).map((c) =>
    act(
      "chat",
      c.title,
      MessageSquare,
      direct("chat_open", { thread: c.id }, "/assistant"),
      c.preview,
      "",
      "chat:" + c.id,
    ),
  );
  const history = state.history
    .slice()
    .reverse()
    .map((h, i) =>
      act(
        "answer",
        h.question,
        BookMarked,
        route(
          "/interview?view=history&entry=" + (state.history.length - 1 - i),
        ),
        [h.topic, h.score + "/10"].join(" · "),
        "",
        "answer:" + (state.history.length - 1 - i),
      ),
    );
  projects.forEach((entry, i) => {
    const p = state.projects[i];
    entry.preview = [
      p.summary,
      p.url,
      Object.keys(p.languages || {}).join(" · "),
    ];
    entry.buttons = [
      act("practice", t("Mock interview"), Mic, () =>
        palette("/interview github " + p.name),
      ),
      act("review", t("Ask Copilot"), Sparkles, () =>
        ask(
          "Review my imported repository " +
            p.name +
            " using project evidence. What should I improve?",
        ),
      ),
    ];
  });
  history.forEach((entry, i) => {
    const h = state.history[state.history.length - 1 - i];
    entry.preview = [entry.detail, h.answer, h.feedback];
    entry.buttons = [
      act("improve", t("Ask Copilot"), Sparkles, () =>
        ask(
          "Help me improve this answer: " +
            h.question +
            "\n" +
            h.answer +
            "\nFeedback: " +
            h.feedback,
        ),
      ),
    ];
  });
  skill.forEach((entry, i) => {
    const name = topics[i],
      item = state.learning_plan?.find((x) => x.topic === name);
    entry.preview = [
      item?.assignment,
      item ? (state.practice[name]?.checks?.length || 0) + "/3" : null,
    ];
    entry.buttons = [
      act(
        "practice",
        t("Mock interview"),
        Mic,
        direct("question", { topic: name, track: "technical" }, "/interview"),
      ),
    ];
  });
  function workspace(client, source) {
    const docs = [],
      lessons = [];
    function document(j) {
      const base = !j,
        id = j?.id || "base",
        data = j || state.base_resume || {};
      const draft = client.getQueryData([
        "resume-draft",
        id,
        data.draft_id || "",
      ]);
      const body =
        draft?.text ??
        (data.draft_saved === false && data.suggestions?.length
          ? [data.original, ...data.suggestions.map((s) => s.text)].join("\n")
          : data.resume);
      if (!body) return;
      const title = base
        ? t("General résumé")
        : t("Tailored résumé") + " · " + j.vacancy.title;
      const path = "/documents?view=" + (base ? "general" : "tailored");
      const record = act(
        "resume",
        title,
        FileText,
        base ? route(path) : direct("select", { job: id }, path),
        j?.vacancy.company || data.template || "",
        "",
        "doc:" + id,
      );
      record.body = body;
      record.preview = [body.slice(0, 300)];
      record.buttons = [
        act("improve", t("Ask Copilot"), Sparkles, () =>
          ask("Review this résumé excerpt:\n" + body.slice(0, 3500)),
        ),
      ];
      docs.push(record);
    }
    document(null);
    if (source && source.trim() !== docs[0]?.body?.trim()) {
      const original = act(
        "resume",
        t("Original résumé"),
        FileText,
        route("/documents?view=general&source=1"),
        t("Library"),
        "",
        "doc:source",
      );
      original.body = source;
      original.preview = [source.slice(0, 300)];
      docs.push(original);
    }
    function plan(items, id, detail) {
      for (const item of items || []) {
        const dest = "/learning?station=" + encodeURIComponent(item.topic);
        const lesson = act(
          "station",
          item.topic,
          BookOpen,
          id === state.active
            ? route(dest)
            : direct("select", { job: id }, dest),
          [detail, (state.practice[item.topic]?.checks?.length || 0) + "/3"]
            .filter(Boolean)
            .join(" · "),
          "",
          "lesson:" + id + ":" + item.topic,
        );
        lesson.body = [
          item.assignment,
          ...(item.resources || []).map((r) => r.title),
          state.practice[item.topic]?.solution,
        ].join(" ");
        lesson.preview = [
          item.assignment,
          ...(item.resources || []).map((r) => r.title),
        ];
        lesson.buttons = skill.find(
          (s) => s.id === "learn:" + item.topic,
        )?.buttons;
        lessons.push(lesson);
      }
    }
    if (!state.active) plan(state.learning_plan, "", "");
    state.jobs.forEach((j, i) => {
      document(j);
      roles[i].body = [
        j.vacancy.text,
        j.notes,
        j.tracking?.contact,
        j.tracking?.next_step,
        ...(j.vacancy.requirements || []).map((r) => r.skill),
      ].join(" ");
      plan(j.plan, j.id, j.vacancy.company || j.vacancy.title);
    });
    state.letters.forEach((l, i) => {
      if (!state.jobs.some((j) => j.id === l.job)) return;
      const letter = act(
        "letter",
        t("Cover letter") + " · " + l.title,
        FileText,
        direct("select", { job: l.job }, "/documents?view=letters&letter=" + i),
        l.company || "",
        "",
        "letter:" + i,
      );
      letter.body = l.text;
      letter.preview = [l.text.slice(0, 300)];
      docs.push(letter);
    });
    const records = [
      ...roles,
      ...projects,
      ...history,
      ...lessons,
      ...docs,
      ...chats,
    ];
    const group = {
      job: "Vacancies",
      repo: "Projects",
      answer: "Interview history",
      station: "Learning",
      resume: "Documents",
      letter: "Documents",
      chat: "Conversations",
    };
    return records.map((r) => ({
      ...r,
      group: group[r.key],
      preview: r.preview || [r.detail],
      openMessage:
        r.key === "chat"
          ? (i) =>
              run(
                "chat_open",
                { thread: r.id.slice(5) },
                "/assistant?message=" + i,
              )
          : undefined,
    }));
  }
  const contextual =
    {
      "/interview": ["weaknesses", "interview"],
      "/documents": ["tailor", "letter"],
      "/applications": ["remind", "compare"],
      "/learning": ["learn", "interview"],
      "/vacancies": ["match", "tailor", "compare"],
      "/discover": ["add", "flow:hunt", "compare"],
      "/library": ["flow:audit", "github"],
      "/assistant": ["flow:weekly", "flow:package", "flow:prep"],
    }[page] || [];
  contextual.unshift(...local.slice(0, 5).map((i) => i.id));
  function intent(raw) {
    const q = raw
      .trim()
      .replace(/[?.!]+$/, "")
      .replace(/^(?:please |can you |could you )+/i, "");
    if (!q || q.includes("\n") || q.length > 500) return;
    if (
      /^(prepare|create|build|generate|make).*(application|everything.*apply)|^application package/i.test(
        q,
      )
    )
      return task("package", raw);
    if (/^(prepare|prep|help me prepare).*interview/i.test(q))
      return task("prep", raw, /next|tomorrow/i.test(q) ? next || job : job);
    if (
      /^(?:find|search|show|look for).*(?:jobs|positions|vacancies|roles)|^job hunt$/i.test(
        q,
      )
    )
      return task("hunt", raw);
    if (
      /^(which|rank|compare|prioritize).*(vacanc|roles|jobs|prioriti)/i.test(q)
    )
      return task("rank", raw);
    if (
      /^(portfolio audit|audit my portfolio|which .*project.*improve)/i.test(q)
    )
      return task("audit", raw);
    if (/^(weekly review|review my week|summari[sz]e my week)/i.test(q))
      return task("weekly", raw);
    if (/^(career gaps|skill gaps|what skills am i missing)/i.test(q))
      return task("gaps", raw);
    if (/^(what .*wrong|review mistakes|what are my weaknesses)/i.test(q))
      return task("weak", raw);
    if (
      /^(?:create|build|make|generate).*(study plan|learning plan|roadmap)|^two.week plan/i.test(
        q,
      )
    )
      return task("plan", raw);
    if (/^(?:tailor|adapt|make).*(résumé|resume|cv)(?:\s|$)/i.test(q))
      return task("tailor", raw);
  }
  function results(raw) {
    const value = raw.trimStart();
    const natural = intent(value);
    if (natural) return [natural];
    const phrase = value.trim().toLowerCase();
    const repo = value
      .trim()
      .match(/^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/?$/i);
    if (repo) {
      const [, owner, name] = repo;
      const sameUser = state.projects.every((p) =>
        p.url
          .toLowerCase()
          .startsWith("https://github.com/" + owner.toLowerCase() + "/"),
      );
      const selected = [
        ...new Set([...state.projects.map((p) => p.name), name]),
      ];
      return [
        act(
          "github",
          t("Import repository") + " · " + owner + "/" + name,
          FolderGit2,
          sameUser
            ? () => {
                if (
                  confirm(
                    t("Sync selected") + " · " + selected.join(", ") + "?",
                  )
                )
                  run("sync", { text: owner, selected });
              }
            : route("/library"),
          sameUser ? t("Sync selected") : t("Manage repositories"),
        ),
      ];
    }
    if (/^https?:\/\/\S+$/i.test(phrase))
      return [
        act(
          "save",
          t("Add vacancy"),
          Plus,
          () => captureUrl(value.trim()),
          value,
        ),
      ];
    if (/^practice .+/i.test(value))
      return results("/interview " + value.slice(9));
    if (/^(?:remote .+|.+ remote) jobs$/.test(phrase))
      return results("/discover " + value.slice(0, -5));
    if (phrase === "weak skills") return results("/weaknesses");
    if (phrase === "applied today")
      return [
        link(
          "today",
          "Applied today",
          CalendarClock,
          "/applications?filter=Today",
        ),
      ];
    if (phrase === "continue learning")
      return [link("continue", "Learning roadmap", BookOpen, "/learning")];
    if (/^follow[ -]up /.test(phrase)) {
      const when = phrase.slice(10);
      const weekday = [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ].indexOf(when);
      const d = new Date();
      if (weekday >= 0)
        d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7 || 7));
      return results("/remind " + (weekday >= 0 ? iso(d) : when));
    }
    if (/^r(?:e|é)sum(?:e|é) for .+/.test(phrase))
      return roles
        .filter((r) => normalize(r.title).includes(phrase.slice(11)))
        .map((r) => ({
          ...task(
            "tailor",
            value,
            state.jobs.find((j) => "job:" + j.id === r.id),
          ),
          id: "tailor-" + r.id,
          detail: r.title,
        }));
    const [firstWord, ...rest] = value.slice(1).split(/\s+/);
    const key = firstWord.toLowerCase();
    const arg = rest.join(" ").trim();
    if (value.startsWith("?"))
      return [
        act(
          "ask",
          value.slice(1).trim() || t("Ask Copilot"),
          Sparkles,
          () => ask(value.slice(1).trim()),
          t("Ask Copilot"),
        ),
      ];
    if (value.startsWith("/") && rest.length) {
      if (key === "topic")
        return [
          act(
            "topic",
            t("Add topic"),
            BookOpen,
            direct("add_topic", { topic: arg }),
            arg || "/topic Docker",
            arg ? "" : t("Optional topic"),
          ),
        ];
      if (key === "note")
        return [
          act(
            "note",
            t("Add note"),
            PencilLine,
            direct("add_note", { job: job?.id, text: arg }),
            arg || detail,
            missing || (!arg ? detail : ""),
          ),
        ];
      if (key === "stage")
        return ["Saved", "Applied", "Interview", "Offer", "Closed"]
          .filter((s) => normalize(s).startsWith(normalize(arg)))
          .map((s) =>
            act(
              "stage",
              t(s),
              BriefcaseBusiness,
              direct("update", { job: job?.id, stage: s }),
              detail,
              missing,
              "stage:" + s,
            ),
          );
      if (key === "theme")
        return ["dark", "light", "system"]
          .filter((x) => x.startsWith(arg))
          .map((x) =>
            act("theme", t(x), Sun, () => theme(x), "", "", "theme:" + x),
          );
      if (key === "remind") {
        const now = new Date();
        now.setDate(now.getDate() + 1);
        const tomorrow = [
          now.getFullYear(),
          String(now.getMonth() + 1).padStart(2, "0"),
          String(now.getDate()).padStart(2, "0"),
        ].join("-");
        const date = !arg || arg === "tomorrow" ? tomorrow : arg;
        const valid =
          /^\d{4}-\d\d-\d\d$/.test(date) &&
          !isNaN(Date.parse(date)) &&
          new Date(date).toISOString().startsWith(date);
        return [
          act(
            "remind",
            t("Follow-up reminder") + " · " + date,
            CalendarClock,
            direct("update", { job: job?.id, reminder: date }, "/applications"),
            detail,
            missing || (!valid ? "YYYY-MM-DD" : ""),
          ),
        ];
      }
      if (key === "discover" && arg) {
        const params = new URLSearchParams({
          q: arg.replace(/\bremote\b/gi, "").trim(),
        });
        if (/\bremote\b/i.test(arg)) params.set("remote", "1");
        return [
          act(
            "discover",
            arg,
            Radar,
            route("/discover?" + params),
            t("Find vacancies"),
          ),
        ];
      }
      if (key === "learn")
        return arg
          ? [learn(arg)]
          : [
              link("learning", "Learning roadmap", BookOpen, "/learning"),
              ...skill,
            ];
      if (key === "interview") {
        const [mode, ...parts] = arg.split(" ");
        const first = mode.toLowerCase();
        const track = Object.hasOwn(tracks, first) ? first : "technical";
        const topic = first === track ? parts.join(" ") : arg;
        const start = (name, repo) =>
          act(
            "interview",
            t(tracks[track]) +
              " · " +
              (repo?.name || name || t("Start interview")),
            Mic,
            direct(
              "question",
              { track, project: repo?.url || "", topic: name, adaptive: true },
              "/interview",
            ),
            state.interview?.current_question
              ? t("Skip question")
              : t("Start interview"),
            track === "vacancy" ? missing : "",
            "start:" + track + ":" + (repo?.url || name),
          );
        if (!arg)
          return [
            ...(state.interview.current_question ? [commands[0]] : []),
            ...Object.keys(tracks).map((x) =>
              act(
                "interview",
                t(tracks[x]),
                Mic,
                () => palette("/interview " + x + " "),
                "/interview " + x,
                "",
                "mode:" + x,
              ),
            ),
          ];
        if (track === "github")
          return projects.length
            ? state.projects
                .filter((p) => normalize(p.name).includes(normalize(topic)))
                .map((p) => start("", p))
            : [commands.find((c) => c.key === "github")];
        return topic
          ? [start(topic)]
          : [start(""), ...topics.slice(0, 10).map((name) => start(name))];
      }
    }
    const source = value.startsWith("@")
      ? roles
      : value.startsWith("#")
        ? skill
        : /^[/>]/.test(value)
          ? commands
          : commands;
    const query = normalize(value.replace(/^[#@/>]/, ""));
    if (!query) return source.filter((item) => !item.key.startsWith("guide-"));
    return source
      .map((c) => {
        const terms = query
          .split(/\s+/)
          .map((word) =>
            Math.max(
              rank(c.key, word),
              rank(normalize(c.title), word),
              rank(normalize(c.detail || ""), word) * 0.5,
            ),
          );
        return [c, Math.min(...terms) + (c.key === query ? 200 : 0)];
      })
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([c]) => c);
  }
  return {
    workspace,
    results,
    commands,
    contextual,
    intent,
    workflow,
    captureUrl,
    ask,
  };
}
