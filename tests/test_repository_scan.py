import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from app import projects, repository_scan as scan, job_search


class ScanTests(unittest.TestCase):
    def test_languages(self):
        for path, source in {
            "main.go": "package main\nfunc start() {}",
            "Service.java": "class Service { void start() {} }",
            "App.cs": "class App { public void start() {} }",
            "view.tsx": "const start = () => <div/>",
            "view.js": "function start() {}",
            "view.ts": "function start(): void {}",
        }.items():
            with self.subTest(path=path):
                facts = scan.analyze(path, source)
                self.assertIn("start", [item["name"] for item in facts["symbols"]])

    def test_notebook(self):
        text = json.dumps({"cells": [{"cell_type": "markdown", "source": ["import redis"]},
                                      {"cell_type": "code", "source": ["import pandas as pd\n"],
                                       "outputs": ["import torch"]},
                                      {"cell_type": "code", "source": ["pd.read_csv('PRIVATE')"]}]})
        facts = scan.analyze("training.ipynb", text)
        self.assertEqual(facts["signals"]["Pandas"]["line"], 2)
        self.assertEqual(set(facts["signals"]), {"Pandas", "Python"})
        self.assertNotIn("PRIVATE", json.dumps(facts))

    def test_connections(self):
        files = {p: scan.analyze(p, text) for p, text in {
            "ui.ts": "fetch('/jobs'); fetch('/wrong')",
            "api.py": "from db import Job\n@app.get('/jobs')\ndef jobs(): pass",
            "db.py": "class Job:\n    __tablename__ = 'jobs'",
            "schema.sql": "-- CREATE TABLE ignored(id INT)\nCREATE TABLE jobs(id INT)"
        }.items()}
        edges = scan.graph(files)
        self.assertIn(dict(source="ui.ts", kind="GET /jobs", target="api.py"), edges)
        self.assertIn(dict(source="api.py", kind="imports", target="db.py"), edges)
        self.assertEqual(sum(e["target"] == "jobs" for e in edges), 2)
        self.assertEqual(len(edges), 4)

    def test_evidence_and_cache(self):
        contents = {"main.py": "import torch\ntorch.zeros(1)", "src/model.py": "import torch\ntorch.ones(1)",
                    "README.md": "PostgreSQL", "requirements.txt": "Django", "vendor/app.py": "bad",
                    "credentials.py": "secret"}
        tree = dict(tree=[dict(path=p, type="blob", sha=p) for p in contents])
        repo = dict(name="sample", default_branch="main", pushed_at="today")
        with TemporaryDirectory() as directory, patch.object(projects.gh, "_api_json", return_value=tree), \
                patch.object(projects.gh, "_get_text", side_effect=lambda u: contents[u.split("/main/")[1]]) as fetch, \
                patch.object(projects.config, "kb_dir", return_value=Path(directory)), \
                patch.object(projects.config, "data_dir", return_value=Path(directory)), \
                patch.object(projects, "listing", return_value=("owner", [repo])), \
                patch.object(job_search.analysis, "_resume_text", return_value=""):
            (Path(directory) / "candidate").mkdir()
            result = projects.sync("owner", ["sample"])
            self.assertEqual(fetch.call_count, 4)
            levels = {s["label"]: s["level"] for s in result[0]["skills"]}
            self.assertEqual(levels["PyTorch"], 5)
            self.assertEqual(levels["PostgreSQL"], 1)
            self.assertEqual(levels["Django"], 2)
            self.assertEqual(job_search.portfolio_skills({}, result)["github"], ["PyTorch", "Python"])
            repo["pushed_at"] = "tomorrow"
            tree["tree"][0]["sha"] = "changed"
            contents["main.py"] = "pass"
            result = projects.sync("owner", ["sample"])
            self.assertEqual(fetch.call_count, 5)
            self.assertEqual(next(s for s in result[0]["skills"] if s["label"] == "PyTorch")["level"], 4)

    def test_training_requires_a_model(self):
        self.assertNotIn("Machine Learning", scan.analyze("sample.py", "item.fit(x)")["signals"])
        source = "from sklearn.linear_model import LogisticRegression\nmodel = LogisticRegression()\nmodel.fit(x,y)"
        self.assertEqual(scan.analyze("train.py", source)["signals"]["Machine Learning"]["line"], 3)

    def test_skill_gap_cites_source_without_assuming_authorship(self):
        data = [{"source": "github_projects.md", "text": "Uses FastAPI\ncall site · FastAPI · https://github.com/a/b/blob/main/api.py#L5"}]
        check = projects.analysis.check_requirement(dict(skill="FastAPI", text="FastAPI", kind="must"),
                                                    lambda *args, **kwargs: data)
        self.assertEqual(check["verdict"], "unverified")
        self.assertIn("api.py#L5", check["evidence"])
