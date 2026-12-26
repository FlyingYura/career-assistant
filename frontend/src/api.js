import { signOut } from "firebase/auth";
import { auth } from "./firebase";

async function failure(res) {
  let detail = "";
  try {
    detail = (await res.json()).detail;
  } catch {}
  return new Error(detail || `HTTP ${res.status}`);
}

async function request(path, options) {
  const user = auth.currentUser;
  if (!user) throw new Error("Please sign in.");
  const headers = new Headers(options?.headers);
  headers.set("Authorization", "Bearer " + (await user.getIdToken()));
  if (user !== auth.currentUser) throw new Error("Account changed.");
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401 && user === auth.currentUser) {
    window.dispatchEvent(new Event("copilot:session-rejected"));
    await signOut(auth);
  }
  if (!res.ok) throw await failure(res);
  return res;
}

const json = (body) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const resumeSource = async () =>
  (await request("/api/resume/source")).json();
export const getStatus = async () => (await request("/api/status")).json();
export const getBriefing = async (session) =>
  (
    await request("/api/briefing?session_id=" + encodeURIComponent(session))
  ).json();
export const updateBriefing = async (body) =>
  (await request("/api/briefing", json(body))).json();
export const discoverCategories = async () =>
  (await request("/api/discover/categories")).json();
export const portfolioSkills = async (sessionId) =>
  (
    await request(
      "/api/profile/skills?session_id=" + encodeURIComponent(sessionId),
    )
  ).json();
export const discover = async (category, portfolio, signal, session_id) =>
  (
    await request("/api/discover", {
      ...json({ category, portfolio, session_id }),
      signal,
    })
  ).json();
export const getState = async (sessionId) =>
  (
    await request(`/api/state?session_id=${encodeURIComponent(sessionId)}`)
  ).json();
export const getKb = async () => (await request("/api/kb")).json();
export const reindexKb = async () =>
  (await request("/api/kb/reindex", { method: "POST" })).json();
export const deleteKbFile = async (kb, name) =>
  (
    await request(`/api/kb/${kb}/${encodeURIComponent(name)}`, {
      method: "DELETE",
    })
  ).json();
export const uploadKbFile = async (kb, file) => {
  const form = new FormData();
  form.append("kb", kb);
  form.append("file", file);
  return (
    await request("/api/kb/upload", { method: "POST", body: form })
  ).json();
};
export const importGithub = async (username) =>
  (
    await request("/api/github/import", json({ username, max_repos: 15 }))
  ).json();
export const loadVacancy = async (sessionId, source) =>
  (
    await request("/api/vacancy", json({ session_id: sessionId, source }))
  ).json();
export const getLetter = async (filename) =>
  (await request(`/api/letters/${encodeURIComponent(filename)}`)).text();

export const deleteChat = async (sessionId, id) =>
  (
    await request(
      "/api/chats/" +
        encodeURIComponent(id) +
        "?session_id=" +
        encodeURIComponent(sessionId),
      { method: "DELETE" },
    )
  ).json();
export async function streamChat(sessionId, message, onEvent, thread) {
  const res = await request(
    "/api/chat",
    json({ session_id: sessionId, message, thread }),
  );
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      if (raw.startsWith("data: ")) onEvent(JSON.parse(raw.slice(6)));
    }
  }
}

export const searchWorkspace = async (session_id, message, signal) =>
  (
    await request("/api/workspace/search", {
      ...json({ session_id, message }),
      signal,
    })
  ).json();

export const searchChats = async (session_id, message, signal) =>
  (
    await request("/api/chats/search", {
      ...json({ session_id, message }),
      signal,
    })
  ).json();

export const command = async (body) =>
  (await request("/api/workspace", json(body))).json();
export const projects = async (username, githubId) => {
  const params = new URLSearchParams(
    githubId ? { github_id: githubId } : { username },
  );
  return (await request("/api/projects?" + params)).json();
};
