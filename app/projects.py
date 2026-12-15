"""Inspect a bounded selection of public files. Never execute repository content."""
import ast
import json
import re
from urllib.parse import quote
from . import config, github_import as gh, analysis

CACHE = "projects.json"


def listing(source):
    user = gh.parse_username(source) if source else gh.username_from_resume()
    repos = gh._api_json(f"/users/{user}/repos", {"per_page": 100, "sort": "pushed", "type": "owner"})
    return user, [r for r in repos if not r.get("fork") and not r.get("private")]


def python_calls(text):
    """Find calls through imported names, without loading candidate code."""
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError, RecursionError):
        return {}
    imports, calls = {}, {}
    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            for alias in node.names:
                imports[alias.asname or alias.name.split(".")[0]] = getattr(node, "module", "") or alias.name
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            target = node.func
            while isinstance(target, ast.Attribute):
                target = target.value
            if isinstance(target, ast.Name) and target.id in imports:
                for skill in analysis.scan_keywords(imports[target.id]):
                    calls.setdefault(skill, node.lineno)
    return calls


def inspect(user, repo):
    name, branch = repo["name"], quote(repo["default_branch"], safe="")
    tree = gh._api_json(f"/repos/{user}/{name}/git/trees/{branch}", {"recursive": 1})
    rev = tree["sha"]
    url = f"https://github.com/{user}/{name}"
    files = [f["path"] for f in tree["tree"] if f["type"] == "blob" and
             f.get("size", 0) < 150000 and not re.search(r"(^|/)(node_modules|vendor|dist|\.venv)/", f["path"])]
    signals = []

    def add(kind, path, label):
        signals.append(dict(kind=kind, path=path, label=label, url=f"{url}/blob/{rev}/{quote(path)}"))

    candidates = []
    for path in sorted(files, key=lambda p: (p.count("/"), p)):
        base = path.split("/")[-1].lower()
        if base in ("dockerfile", "docker-compose.yml", "compose.yaml", "docker-compose.yaml"):
            add("configuration", path, "Docker")
        elif path.startswith(".github/workflows/"):
            add("configuration", path, "CI/CD")
        elif "/tests/" in "/" + path or base.startswith("test_"):
            add("tests", path, "Testing")
        elif base in ("package.json", "requirements.txt", "pyproject.toml"):
            candidates.insert(0, (path, "dependency"))
        elif base.endswith((".py", ".js", ".jsx", ".tsx", ".ts")):
            candidates.append((path, "source import"))
    for path, kind in candidates[:10]:
        text = gh._get_text(f"{gh.RAW}/{user}/{name}/{rev}/{quote(path)}") or ""
        if path.endswith(".py"):
            for skill, lineno in python_calls(text).items():
                add("call site", path, skill)
                signals[-1]["url"] += f"#L{lineno}"
        if kind == "source import":
            text = "\n".join(re.findall(r"(?m)^\s*(?:import |from |(?:const|let) .+require\().*$", text))
        for skill in analysis.scan_keywords(text):
            add(kind, path, skill)
    return dict(name=name, url=url, language=repo.get("language"), pushed=repo["pushed_at"],
                description=repo.get("description"), topics=repo.get("topics", []), signals=signals[:100],
                readme=gh.clean_readme(gh.fetch_readme(user, name, rev)))


def sync(source, selected):
    user, repos = listing(source)
    path = config.DATA_DIR / CACHE
    cache = json.loads(path.read_text("utf8")) if path.exists() else {}
    entries = []
    for repo in repos:
        name = repo["name"]
        if name not in selected:
            continue
        key = f"{user}/{name}"
        if cache.get(key, {}).get("pushed") != repo["pushed_at"]:
            cache[key] = inspect(user, repo)
        entries.append(cache[key])
    if not entries or len(entries) != len(set(selected)):
        raise ValueError("Select available public repositories.")
    path.write_text(json.dumps(cache), encoding="utf8")
    md = gh.build_markdown(user, entries)
    for e in entries:
        md += "\n### " + e["name"] + " files\n" + "\n".join(
            f"{s['kind']} · {s['label']} · {s['url']}" for s in e["signals"]) + "\n"
    (config.KB_DIR / "candidate" / gh.OUTPUT_NAME).write_text(md, encoding="utf8")
    return [{k: v for k, v in e.items() if k != "readme"} for e in entries]


def readme_highlights(readme, skills):
    """Keep the overview and one relevant feature, using repository wording."""
    candidates = []
    skip = False
    for line in readme.splitlines():
        line = line.strip()
        heading = re.fullmatch(r"\*\*(.+?)\*\*|#{1,6}\s+(.+)", line)
        if heading:
            label = heading[1] or heading[2]
            skip = bool(re.search(r"install|setup|getting started|quick start|usage|requirements|"
                                  r"license|contribut|roadmap|future|todo|credits|running locally|how to run", label, re.I))
            continue
        if skip or line.startswith(("|", "!", "$", "http")):
            continue
        line = re.sub(r"^(?:[-*+•]|\d+\.)\s+", "", line).replace("**", "").replace(chr(96), "")
        for sentence in re.split(r"(?<=[.!?])\s+", line):
            sentence = sentence.strip()
            if len(sentence) < 24 or re.search(
                r"https?://|^\s*(?:pip |npm |git |docker |python |from |import |cd |clone |run |install )|"
                r"\b(?:planned|will add|coming soon|future work|my|I|we|our)\b", sentence, re.I
            ):
                continue
            if len(sentence) > 235:
                sentence = sentence[:232].rsplit(" ", 1)[0].rstrip(",:;") + "…"
            if sentence not in candidates:
                candidates.append(sentence)
    if not candidates:
        return []
    overview, *features = candidates
    features = [s for s in features if len(overview) + len(s) <= 365]
    if not features:
        return [overview]
    return [overview, max(features, key=lambda s: sum(k in s.lower() for k in skills))]


def portfolio(state, requirements):
    """Use the currently indexed import, including older README-only imports."""
    path = config.KB_DIR / "candidate" / gh.OUTPUT_NAME
    if not path.is_file():
        return []
    selected = {p["url"].rstrip("/"): p for p in state.projects}
    skills = {r["skill"].lower() for r in requirements}
    ranked = []
    sections = re.split(r"(?m)^## ", path.read_text("utf8"))[1:]
    for section in sections:
        name, _, body = section.partition("\n")
        body = body.split("\n### ")[0]
        link = re.search(r"Repository: (https://github\.com/[\w.-]+/[\w.-]+)", body)
        if not link:
            continue
        url = link[1].rstrip(".")
        project = selected.get(url, {})
        desc = re.search(r"(?m)^Description: (.+)", body)
        description = project.get("description") or (desc[1] if desc else "")
        highlights = readme_highlights(body.partition("README:")[2], skills)
        language = re.search(r"Main language: ([\w+#.-]+)", body)
        stack = [project.get("language") or (language[1].rstrip(".") if language else "")]
        stack += [s["label"] for s in project.get("signals", []) if s["kind"] != "dependency"]
        stack = list(dict.fromkeys(filter(None, stack)))[:5]
        if not highlights and description:
            highlights = [" ".join(description.split())[:240]]
        lines = [f"### {name.strip()}"]
        lines.extend(f"- {point}" for point in highlights)
        if stack:
            lines.append("Technologies: " + ", ".join(stack))
        if not stack and not highlights:
            continue
        lines.append(url)
        description = " ".join(highlights) or lines[1]
        score = sum(k in " ".join(lines).lower() for k in skills)
        ranked.append((score, dict(selected=bool(project), skill=name.strip(), source=url, evidence=description or url,
                                   text="\n".join(lines), original="", project=True)))
    return [item for _, item in sorted(ranked, key=lambda x: -x[0])]
