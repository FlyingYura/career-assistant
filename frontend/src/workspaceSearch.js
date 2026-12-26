import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { resumeSource, searchWorkspace } from "./api";

export const sections = [
  "All",
  "Vacancies",
  "Projects",
  "Interview history",
  "Learning",
  "Documents",
  "Conversations",
  "Actions",
];
const normalize = (s) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function workspaceMatches(records, query, hits, scope) {
  const words = normalize(query).split(/\s+/);
  const groups = new Map();
  for (const r of records) {
    if (scope !== "All" && scope !== r.group) continue;
    const title = normalize(r.title);
    const body = [
      ...new Set([r.detail, r.body, ...r.preview].filter(Boolean)),
    ].join(" ");
    const full = normalize(title + " " + body);
    const match = hits[r.id];
    const literal = words.every((w) => full.includes(w));
    if (!literal && !match) continue;
    const score =
      title === normalize(query)
        ? 100
        : words.every((w) => title.includes(w))
          ? 80
          : literal || !match?.related
            ? 60
            : 30;
    const offset = normalize(body).indexOf(words[0]);
    const excerpt =
      match?.snippet ||
      (offset >= 0 && query
        ? body.slice(Math.max(0, offset - 45), offset + 165)
        : "");
    const preview =
      excerpt && !r.preview.some((p) => p?.includes(excerpt))
        ? [excerpt, ...r.preview]
        : r.preview;
    const result = {
      ...r,
      score,
      preview,
      related: !literal && match?.related,
      detail: score < 80 && excerpt ? excerpt : r.detail,
      execute:
        match?.message != null && r.openMessage
          ? () => r.openMessage(match.message)
          : r.execute,
    };
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group).push(result);
  }
  return Array.from(groups.values(), (g) => g.sort((a, b) => b.score - a.score))
    .sort((a, b) => b[0].score - a[0].score)
    .flat();
}

export function useWorkspaceSearch(
  actions,
  text,
  scope,
  sessionId,
  recent,
  stars,
) {
  const client = useQueryClient();
  const [source, setSource] = useState("");
  const [remote, setRemote] = useState(null);
  const prefix = text.trimStart()[0];
  const command = /^[/?#>]/.test(text.trimStart());
  const query =
    command || scope === "Actions" ? "" : text.replace(/^\s*@/, "").trim();
  const section = prefix === "@" ? "Vacancies" : scope;
  useEffect(() => {
    let current = true;
    resumeSource()
      .then((r) => {
        if (current) setSource(r.text || "");
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [sessionId]);
  const records = useMemo(
    () => actions.workspace(client, source),
    [actions, client, source],
  );
  useEffect(() => {
    if (!query) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchWorkspace(sessionId, query, ctrl.signal)
        .then((hits) => {
          if (!ctrl.signal.aborted) setRemote({ query, hits });
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setRemote({ query, failed: true });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, sessionId]);
  const status = remote?.query === query ? remote : null;
  const shortcuts = prefix === "@" ? [] : actions.results(text);
  if (command || section === "Actions") return { matches: shortcuts };
  const found = workspaceMatches(records, query, status?.hits || {}, section);
  const extras = shortcuts;
  if (!query && section === "All") {
    const all = [...extras, ...found];
    const selected = new Set();
    const matches = [];
    function append(item, heading) {
      if (item && !selected.has(item.id)) {
        selected.add(item.id);
        matches.push({ ...item, heading });
      }
    }
    stars.forEach((id) =>
      append(
        all.find((r) => r.id === id),
        "Favorites",
      ),
    );
    recent.forEach((id) =>
      append(
        all.find((r) => r.id === id),
        "Recent activity",
      ),
    );
    actions.contextual.slice(0, 4).forEach((id) =>
      append(
        all.find((r) => r.id === id),
        "Suggested actions",
      ),
    );
    for (const group of sections.slice(1, -1))
      append(
        found.find((r) => r.group === group),
        "Workspace",
      );
    extras.forEach((r) => append(r, "Actions"));
    return { matches };
  }
  return {
    matches: section === "All" ? [...found, ...extras] : found,
    loading: !!query && !status,
    failed: status?.failed,
  };
}
