import { tracks } from "./model";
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
    act("settings", t("Settings"), Settings, () => open("settings")),
    act("appearance", t("Personalization"), Palette, () =>
      open("personalization"),
    ),
  ];
  if (state.interview?.current_question)
    commands.unshift(
      link("resume-interview", "Mock interview", Mic, "/interview"),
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
      () => palette("/interview github " + p.name),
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
        "answer:" + i,
      ),
    );
  const contextual =
    {
      "/interview": ["weaknesses", "interview"],
      "/documents": ["tailor", "letter"],
      "/applications": ["remind", "compare"],
      "/learning": ["learn", "interview"],
      "/vacancies": ["match", "tailor", "compare"],
    }[page] || [];
  function results(raw) {
    const value = raw.trimStart();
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
          : [
              ...commands,
              ...roles,
              ...skill,
              ...projects,
              ...history,
              ...chats,
            ];
    const query = normalize(value.replace(/^[#@/>]/, ""));
    if (!query) return source;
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
  return { results, commands, contextual };
}
