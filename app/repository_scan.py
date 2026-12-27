"""Bounded, static repository analysis. Persist identifiers and locations only."""
import ast
from collections import defaultdict
from functools import lru_cache
from importlib import import_module
import json
import posixpath
import re

from . import analysis

LANG = dict(py="Python", ts="TypeScript", tsx="TypeScript", js="JavaScript",
            jsx="JavaScript", rs="Rust", go="Go", java="Java", cpp="C++",
            cs="C#", php="PHP", rb="Ruby", ipynb="Jupyter", sql="SQL")
GRAMMAR = dict(js="javascript", jsx="javascript", ts="typescript", tsx="typescript",
               java="java", cs="c_sharp", go="go")
MANIFEST = {"package.json", "requirements.txt", "pyproject.toml", "go.mod", "pom.xml"}
IGNORE = re.compile(r"(^|/)(node_modules|vendor|dist|build|target|\.?venv|__pycache__|"
                    r"generated|coverage|\.next|bin|obj|\.ipynb_checkpoints)/|"
                    r"(\.min|\.generated|\.g|\.d)\.[^.]+$|(^|/)(secrets?|credentials?|\.env)([./]|$)", re.I)
TEST = re.compile(r"(^|/)(__tests__|tests?|e2e)/|(^|/)test_|[._](test|spec)\.", re.I)
ALIASES = {"torch": "PyTorch", "cv2": "Computer Vision", "express": "Express",
           "sqlalchemy": "SQLAlchemy", "psycopg": "PostgreSQL", "asyncpg": "PostgreSQL",
           "org.springframework": "Spring", "Microsoft.AspNetCore": "ASP.NET Core"}


def select(files, limit=32):
    """Round-robin across directories and languages after ranking entry points."""
    buckets = defaultdict(list)
    for path in files:
        base = posixpath.basename(path).lower()
        ext = base.rsplit(".", 1)[-1]
        if base in MANIFEST or base.endswith(".csproj"):
            priority = 0
        elif ext in GRAMMAR or ext in ("py", "sql", "ipynb"):
            priority = 1 if ext in ("sql", "ipynb") or re.search(
                r"main|app|index|api|model|schema|route|controller|server|service|train", base) else 2
            if TEST.search(path):
                priority = 3
        else:
            continue
        buckets[path.partition("/")[0] if "/" in path else "", ext].append((priority, path))
    ranked = [(i, rank, path.count("/"), path) for group in buckets.values()
              for i, (rank, path) in enumerate(sorted(group))]
    return [row[-1] for row in sorted(ranked)[:limit]], len(ranked)


@lru_cache
def grammar(ext):
    from tree_sitter import Language
    module = import_module("tree_sitter_" + GRAMMAR[ext])
    return Language(getattr(module, "language_" + ext if ext == "tsx" else
                            "language_typescript" if ext == "ts" else "language")())


def nodes(root):
    stack = [root]
    while stack:
        node = stack.pop()
        yield node
        stack.extend(reversed(node.named_children))


def analyze(path, text):
    base = posixpath.basename(path).lower()
    ext = base.rsplit(".", 1)[-1]
    signals, symbols, imports, calls = {}, [], [], []
    packages = {}
    result = dict(signals=signals, symbols=symbols, imports=imports, calls=calls)

    def signal(label, kind, line, level):
        if level > signals.get(label, {}).get("level", 0):
            signals[label] = dict(kind=kind, line=line, level=level)

    def symbol(kind, name, line):
        if len(symbols) < 40 and re.fullmatch(r"[\w$.]{1,90}", name):
            symbols.append(dict(kind=kind, name=name, line=line))

    def package(name, line, used=False):
        if not name or name.startswith(".") or len(name) > 180:
            return
        if name not in packages:
            packages[name] = [label for prefix, label in ALIASES.items()
                              if name == prefix or name.startswith(prefix + ".")] or analysis.scan_keywords(name)
        for label in packages[name]:
            signal(label, "call site" if used else "source import", line, 4 if used else 3)

    def route(method, value, line, client=False):
        if not isinstance(value, str) or not re.fullmatch(r"/[\w/:{}.-]{0,99}", value):
            return
        if re.search(r"[\w-]{32}", value):
            return
        name = method.upper() + " " + value
        if client:
            calls.append(name)
        else:
            symbols.append(dict(kind="endpoint", name=name, line=line))
            signal("REST API", "endpoint", line, 4)

    if base in MANIFEST or base.endswith(".csproj"):
        if base == "package.json":
            data = json.loads(text)
            text = "\n".join(k for group in ("dependencies", "devDependencies", "peerDependencies")
                             for k in data.get(group, {}))
        for label in analysis.scan_keywords(re.sub(r"(?m)#.*", "", text)):
            signal(label, "dependency", 0, 2)
        for prefix, label in ALIASES.items():
            if re.search(r"(?<![\w-])" + re.escape(prefix) + r"\b", text):
                signal(label, "dependency", 0, 2)
    elif ext == "sql":
        sql = re.sub(r"--[^\n]*|/\*.*?\*/", lambda m: "\n" * m[0].count("\n"), text, flags=re.S)
        for m in re.finditer(r'\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?["\x60\[]?([\w.]+)', sql, re.I):
            line = sql.count("\n", 0, m.start()) + 1
            symbol("table", m[1], line)
            signal("SQL", "schema", line, 4)
            if len(symbols) >= 40:
                break
    elif ext in ("py", "ipynb"):
        sources = [text]
        if ext == "ipynb":
            cells = json.loads(text)["cells"]
            sources = ["".join(c["source"]) for c in cells if c.get("cell_type") == "code"]
            result["cells"] = len(sources)
        aliases, models = {}, set()
        for index, source in enumerate(sources, 1):
            if not source.strip():
                continue
            try:
                root = ast.parse(re.sub(r"(?m)^[%!].*", "", source) if ext == "ipynb" else source)
            except (SyntaxError, ValueError, RecursionError):
                result["partial"] = True
                continue
            for n in ast.walk(root):
                line = index if ext == "ipynb" else getattr(n, "lineno", 0)
                if isinstance(n, (ast.Import, ast.ImportFrom)):
                    for a in n.names:
                        module = ("." * n.level + (n.module or "") if isinstance(n, ast.ImportFrom) else a.name)
                        aliases[a.asname or a.name.split(".")[0]] = module
                        package(module, line)
                        imports.append(module + a.name if module.endswith(".") else module)
                elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    symbol("class" if isinstance(n, ast.ClassDef) else "function", n.name, line)
                    signal("Python", "definition", line, 4)
                    for dec in n.decorator_list:
                        if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.args:
                            if dec.func.attr in ("get", "post", "put", "delete", "patch"):
                                route(dec.func.attr, getattr(dec.args[0], "value", None), line)
                elif isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "__tablename__" for t in n.targets):
                    value = getattr(n.value, "value", None)
                    if isinstance(value, str):
                        symbol("table", value, line)
                elif isinstance(n, ast.Assign) and isinstance(n.value, ast.Call):
                    constructor = n.value.func
                    while isinstance(constructor, ast.Attribute):
                        constructor = constructor.value
                    module = aliases.get(getattr(constructor, "id", ""), "")
                    if module.split(".")[0] in ("sklearn", "tensorflow", "keras", "torch", "xgboost"):
                        models.update(t.id for t in n.targets if isinstance(t, ast.Name))
                elif isinstance(n, ast.Call):
                    target = n.func
                    if (isinstance(target, ast.Attribute) and target.attr in ("fit", "fit_transform", "predict", "evaluate")
                            and getattr(target.value, "id", "") in models):
                        symbol("method", target.value.id + "." + target.attr, line)
                        signal("Machine Learning", "call site", line, 4)
                    while isinstance(target, ast.Attribute):
                        target = target.value
                    if isinstance(target, ast.Name) and target.id in aliases:
                        package(aliases[target.id], line, True)
                        signal("Python", "call site", line, 4)
    elif ext in GRAMMAR:
        from tree_sitter import Parser
        root = Parser(grammar(ext)).parse(text.encode()).root_node
        if root.has_error:
            result["partial"] = True
        bindings = {}
        for n in nodes(root):
            line = n.start_point.row + 1
            if n.type in ("annotation", "attribute") and n.end_byte - n.start_byte < 160:
                annotation = re.fullmatch(r'@?(?:Http)?(Get|Post|Put|Delete|Patch)(?:Mapping)?\("(/[^"]*)"\)',
                                          n.text.decode())
                if annotation:
                    route(annotation[1], annotation[2], line)
            elif n.type in ("function_declaration", "class_declaration", "method_definition",
                          "method_declaration", "interface_declaration", "type_spec", "local_function_statement",
                          "variable_declarator"):
                if n.type == "variable_declarator" and not any(
                        c.type in ("arrow_function", "function_expression") for c in n.named_children):
                    continue
                name = n.child_by_field_name("name")
                if name:
                    symbol(n.type.split("_")[0] if n.type != "variable_declarator" else "function",
                           name.text.decode(), line)
                    signal(LANG[ext], "definition", line, 4)
            elif n.type in ("import_statement", "import_declaration", "using_directive", "import_spec"):
                source = n.child_by_field_name("source") or n.child_by_field_name("path")
                module = source.text.decode()[1:-1] if source else re.sub(
                    r"^(import|using)\s+|;", "", n.text.decode())
                imports.append(module)
                package(module, line)
                if source:
                    for child in nodes(n):
                        if child.type == "identifier":
                            bindings[child.text.decode()] = module
            elif n.type in ("call_expression", "invocation_expression", "method_invocation"):
                fn = n.child_by_field_name("function") or n.child_by_field_name("name")
                args = n.child_by_field_name("arguments")
                if not fn or fn.end_byte - fn.start_byte > 100:
                    continue
                name = fn.text.decode()
                if name.split(".")[0] in bindings:
                    package(bindings[name.split(".")[0]], line, True)
                if args and args.named_children:
                    first = args.named_children[0]
                    if first.type not in ("string", "interpreted_string_literal"):
                        continue
                    value = first.text.decode()[1:-1]
                    if name == "require":
                        package(value, line)
                        imports.append(value)
                    elif name in ("http.HandleFunc", "http.Handle"):
                        route("ANY", value, line)
                    elif name == "fetch" and len(args.named_children) == 1:
                        route("GET", value, line, True)
                    elif re.fullmatch(r"(app|router|server|axios|api)\.(get|post|put|patch|delete)", name, re.I):
                        route(name.split(".")[1], value, line, name.startswith(("axios.", "api.")))
    result["imports"] = sorted({m for m in imports if re.fullmatch(r"[\w./-]{1,150}", m)})[:60]
    result["symbols"] = symbols[:40]
    result["calls"] = calls[:40]
    return result


def graph(files):
    """Only connect resolvable imports, exact HTTP matches and declared tables."""
    routes = defaultdict(set)
    for path, data in files.items():
        for item in data["symbols"]:
            if item["kind"] == "endpoint":
                routes[item["name"]].add(path)
    edges = set()
    for path, data in files.items():
        folder = posixpath.dirname(path)
        for name in data["imports"]:
            if path.endswith((".py", ".ipynb")):
                depth = len(name) - len(name.lstrip("."))
                root = posixpath.join(folder, "../" * (depth - 1)) if depth else ""
                stem = posixpath.normpath(posixpath.join(root, name.lstrip(".").replace(".", "/")))
                targets = [stem + ".py", stem + "/__init__.py"]
            elif name.startswith("."):
                stem = posixpath.normpath(posixpath.join(folder, name))
                targets = [stem] + [stem + mid + ext for mid in (".", "/index.") for ext in ("ts", "tsx", "js", "jsx")]
            else:
                continue
            target = next((t for t in targets if t in files), None)
            if target and target != path:
                edges.add((path, target, "imports"))
        for call in data["calls"]:
            if len(routes[call]) == 1 and path not in routes[call]:
                edges.add((path, next(iter(routes[call])), call))
        for item in data["symbols"]:
            if item["kind"] == "table":
                edges.add((path, item["name"], "defines table"))
    return [dict(source=a, target=b, kind=k) for a, b, k in sorted(edges, key=lambda e: (e[2], e))[:60]]
