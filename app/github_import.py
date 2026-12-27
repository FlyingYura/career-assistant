from __future__ import annotations

import re

import requests

from . import config

API = "https://api.github.com"
RAW = "https://raw.githubusercontent.com"
README_NAMES = ("README.md", "readme.md", "Readme.md", "README.MD", "README.markdown", "README.rst", "README.txt", "README")
MAX_README_CHARS = 2500
OUTPUT_NAME = "github_projects.md"
UA = {"User-Agent": "career-copilot"}


class GitHubError(RuntimeError):
    pass


def parse_username(value: str) -> str:
    text = (value or "").strip()
    match = re.search(r"github\.com/([A-Za-z0-9-]+)", text)
    if match:
        return match.group(1)
    text = text.lstrip("@").strip("/")
    if re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}", text):
        return text
    raise GitHubError("Could not understand that GitHub username or link.")


def login_from_id(account_id: str) -> str:
    """Resolve the durable provider ID to the current public GitHub login."""
    if not re.fullmatch(r"[1-9][0-9]{0,19}", account_id):
        raise GitHubError("Invalid GitHub account ID.")
    profile = _api_json(f"/user/{account_id}")
    if not isinstance(profile, dict) or str(profile.get("id")) != account_id:
        raise GitHubError("Could not confirm the GitHub profile.")
    return parse_username(profile.get("login", ""))


def username_from_resume() -> str:
    for path in sorted((config.kb_dir() / "candidate").glob("*")):
        if path.name == OUTPUT_NAME or path.suffix.lower() not in (".md", ".txt"):
            continue
        match = re.search(r"github\.com/([A-Za-z0-9-]+)", path.read_text(encoding="utf-8", errors="ignore"))
        if match:
            return match.group(1)
    raise GitHubError("No GitHub username given and none found in the resume. Send your GitHub username.")


def _api_json(path: str, params: dict | None = None):
    headers = {**UA, "Accept": "application/vnd.github+json"}
    if config.GITHUB_TOKEN and not config.account.get():
        headers["Authorization"] = f"Bearer {config.GITHUB_TOKEN}"
    try:
        response = requests.get(API + path, headers=headers, params=params, timeout=20)
    except requests.RequestException as exc:
        raise GitHubError(f"Network error while contacting GitHub: {exc}") from exc
    if response.status_code == 404:
        raise GitHubError("GitHub user not found.")
    if response.status_code in (403, 429):
        raise GitHubError("GitHub API rate limit reached. Set GITHUB_TOKEN in .env (a token without any "
                          "scopes is enough) or try again in an hour.")
    if response.status_code >= 400:
        raise GitHubError(f"GitHub API returned HTTP {response.status_code}.")
    return response.json()


def _get_text(url: str) -> str | None:
    try:
        with requests.get(url, headers=UA, timeout=15, stream=True) as response:
            if response.status_code != 200:
                return None
            data = bytearray()
            for chunk in response.iter_content(32768):
                data.extend(chunk)
                if len(data) > 900000:
                    return None
            return data.decode("utf-8", errors="replace")
    except requests.RequestException:
        return None


def fetch_readme(owner: str, repo: str, branch: str) -> str:
    for name in README_NAMES:
        text = _get_text(f"{RAW}/{owner}/{repo}/{branch}/{name}")
        if text:
            return text
    return ""


def clean_readme(text: str) -> str:
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"```.*?```", "", text, flags=re.S)
    text = re.sub(r"~~~.*?~~~", "", text, flags=re.S)
    text = re.sub(r"\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)", "", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"^#{1,6}\s*(.+?)\s*#*\s*$", r"**\1**", text, flags=re.M)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    out, blank = [], 0
    for ln in lines:
        if ln:
            out.append(ln)
            blank = 0
        elif out and blank == 0:
            out.append("")
            blank = 1
    cleaned = "\n".join(out).strip()
    if len(cleaned) > MAX_README_CHARS:
        cut = cleaned[:MAX_README_CHARS]
        cleaned = cut[:cut.rfind("\n")] if "\n" in cut[MAX_README_CHARS // 2:] else cut
    return cleaned


def build_markdown(username: str, entries: list[dict]) -> str:
    lines = [f"# GitHub projects (imported from github.com/{username})", ""]
    for e in entries:
        lines.append(f"## {e['name']}")
        facts = [f"Repository: {e['url']}"]
        if e["language"]:
            facts.append(f"Main language: {e['language']}")
        if e["topics"]:
            facts.append("Topics: " + ", ".join(e["topics"]))
        if e["pushed"]:
            facts.append(f"Last push: {e['pushed']}")
        lines.append(". ".join(facts) + ".")
        if e["description"]:
            lines.append(f"Description: {e['description']}")
        if e["readme"]:
            lines += ["", "README:", e["readme"]]
        lines.append("")
    return "\n".join(lines).strip() + "\n"


def import_profile(source: str, max_repos: int = 15, include_forks: bool = False, progress=None) -> dict:
    progress = progress or (lambda _text: None)
    username = parse_username(source) if (source or "").strip() else username_from_resume()
    progress(f"Listing public repositories of {username}...")
    repos = _api_json(f"/users/{username}/repos", {"per_page": 100, "sort": "pushed", "type": "owner"})
    candidates = [r for r in repos if not r.get("private") and (include_forks or not r.get("fork"))]
    candidates.sort(key=lambda r: r.get("pushed_at") or "", reverse=True)
    candidates = candidates[:max(1, min(max_repos, 40))]

    entries, skipped = [], []
    for i, repo in enumerate(candidates, 1):
        progress(f"Reading README {i}/{len(candidates)}: {repo['name']}")
        readme = clean_readme(fetch_readme(username, repo["name"], repo.get("default_branch") or "main"))
        description = (repo.get("description") or "").strip()
        if not readme and not description:
            skipped.append(repo["name"])
            continue
        entries.append({"name": repo["name"], "url": repo.get("html_url", ""), "language": repo.get("language") or "",
                        "topics": repo.get("topics") or [], "pushed": (repo.get("pushed_at") or "")[:10],
                        "description": description, "readme": readme})
    if not entries:
        raise GitHubError("No public repositories with a README or description were found.")

    path = config.kb_dir() / "candidate" / OUTPUT_NAME
    path.write_text(build_markdown(username, entries), encoding="utf-8")
    return {"username": username, "file": OUTPUT_NAME,
            "imported": [{"name": e["name"], "language": e["language"], "has_readme": bool(e["readme"])} for e in entries],
            "skipped": skipped}
