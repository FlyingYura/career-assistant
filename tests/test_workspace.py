"""Run in a separate process from the stubbed offline tests."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import actions, analysis, config, projects, storage, workflow
from app.evidence import duration
from app.state import AppState


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        (root / "candidate").mkdir()
        replace = patch.multiple(config, DATA_DIR=root, KB_DIR=root, OUTPUT_DIR=root)
        replace.start()
        self.addCleanup(replace.stop)
        self.state = AppState("test")
        self.state.add({"title": "First", "requirements": []})

    def test_guidance_survives_restart_without_finishing_early(self):
        workflow.execute(self.state, workflow.Command(
            session_id="test", action="guidance", profile={"years": 0, "role": "Engineer"},
            guidance={"goals": ["interview", "jobs"], "step": 3}))
        storage.save(self.state)
        restored = storage.restore("test")
        self.assertFalse(restored.onboarded)
        self.assertEqual(restored.guidance["step"], 3)
        self.assertEqual(restored.guidance["goals"], ["interview", "jobs"])
        self.assertEqual(restored.profile["years"], 0)
        self.assertFalse(AppState("another").guidance)
        workflow.execute(restored, workflow.Command(
            session_id="test", action="guidance",
            guidance={**restored.guidance, "finished": True, "dismissed": True}))
        self.assertTrue(restored.onboarded)
        self.assertEqual(restored.profile["role"], "Engineer")
        self.assertTrue(restored.guidance["dismissed"])

    def test_invalid_setup_steps_and_goals_are_rejected(self):
        for data in ({"step": -1}, {"step": 5}, {"goals": ["unknown"]}):
            with self.assertRaises(ValueError):
                workflow.Command(session_id="test", action="guidance", guidance=data)

    def test_split_vacancies(self):
        from app.vacancy import split_sources
        a = "Python Developer\n" + "Create APIs with Python and Docker. " * 4
        b = "Data Analyst\n" + "Prepare SQL reports. " * 6
        for sep in ("\n---\n", "\n\n"):
            self.assertEqual(split_sources(a+sep+b), [a.strip(), b.strip()])
        self.assertEqual(split_sources("https://a.org/1 https://b.org/2"), ["https://a.org/1","https://b.org/2"])
        self.assertEqual(len(split_sources(a+"\n\nApply at https://a.org/1")), 1)

    def test_duration(self):
        self.assertEqual(duration("5 years of sales. 6 months of Python", ["Python"]), 0)
        self.assertEqual(duration("3 years of Python", ["Python"]), 3)
        self.assertEqual(duration("2020-01 – 2022-01 Python\n2021-01 - 2023-01 Python", ["Python"]), 3)

    def test_mention(self):
        for text, source in [("Future plans: Kubernetes", "resume.md"),
                             ("Kubernetes", "github_projects.md"), ("No Kubernetes experience", "resume.md")]:
            result = analysis.check_requirement({"skill": "Kubernetes", "text": "Kubernetes"},
                lambda *a, **k: [dict(text=text, source=source)])
            self.assertEqual(result["verdict"], "unverified")

    def test_database_roundtrip(self):
        key = self.state.active
        self.state.gap_report = {"score": 87}
        self.state.add({"title": "Second"})
        workflow.execute(self.state, workflow.Command(session_id="test", action="update", job=key, stage="Applied"))
        storage.save(self.state)
        restored = storage.restore("test")
        restored.select(key)
        self.assertEqual(restored.vacancy["title"], "First")
        self.assertTrue(restored.jobs[key]["applied"])
        self.assertEqual(restored.gap_report["score"], 87)
        restored.invalidate("new")
        self.assertIsNone(restored.gap_report)
        self.assertFalse(any(j["report"] for j in restored.jobs.values()))

    def test_review(self):
        actions.store_letter(self.state, "Draft", ["unsupported"])
        self.assertNotIn("filename", self.state.letters[0])
        self.assertFalse(list(config.OUTPUT_DIR.glob("*.txt")))

    def test_call_sites(self):
        self.assertEqual(projects.python_calls("from fastapi import FastAPI as App\napp = App()"), {"FastAPI": 2})
        self.assertFalse(projects.python_calls("from fastapi import FastAPI"))

    def test_project_cache(self):
        repo = dict(name="demo", default_branch="main", pushed_at="2025-01-01")
        tree = dict(sha="abc", tree=[dict(path=p,type="blob") for p in
                    ["Dockerfile","requirements.txt","tests/test_app.py","app.py",".github/workflows/test.yml"]])
        with patch.object(projects, "listing", return_value=("example",[repo])), \
             patch.object(projects.gh, "_api_json", return_value=tree) as api, \
             patch.object(projects.gh, "_get_text", return_value="from fastapi import FastAPI"):
            first = projects.sync("example", ["demo"])
            self.assertEqual({s["kind"] for s in first[0]["signals"]},
                             {"configuration","tests","dependency","source import"})
            self.assertEqual(first, projects.sync("example", ["demo"]))
            api.assert_called_once()
            self.state.projects = first
            self.state.gap_report = {"items": []}
            (config.KB_DIR / "candidate/resume.md").write_text("# Example Candidate")
            job = self.state.jobs[self.state.active]
            workflow.tailor(self.state, job)
            self.assertEqual(job["suggestions"][0]["skill"], "Demo")
            self.assertTrue(job["suggestions"][0]["selected"])

    def test_cached_project_qualifiers(self):
        facts = ["Stored conversation history in SQLite."]
        points = ["Used temporary storage for SQLite.", "Stored conversation history in SQLite."]
        self.assertEqual(projects.checked_bullets(points, facts), facts)

    def test_resume_project_style(self):
        self.assertEqual(projects.display_name("career-assistant"), "Career assistant")
        self.assertEqual(projects.display_name("nlp_sentiment-analysis"), "NLP sentiment analysis")
        raw = """# Portfolio
## career-assistant
Repository: https://github.com/example/career-assistant. Main language: Python.
README:
A local application for comparing vacancy requirements against a resume.
**Features**
- Built a FastAPI backend to process vacancy descriptions.
- Implemented keyword matching for programming skills.
- Stored application notes and interview results in SQLite.
- Tested application tracking with a browser automation suite.
**Installation**
Run the development server locally with Python.
"""
        (config.KB_DIR / "candidate/github_projects.md").write_text(raw, encoding="utf8")
        fake = [dict(id=0, bullets=["Claimed a 200% improvement in response times.",
                                    "Added unsupported Kubernetes components to the app.",
                                    "See https://example.org for the source code."])]
        with patch.object(projects.llm, "chat_json", return_value=fake):
            item, = projects.portfolio(self.state, [{"skill":"FastAPI"}])
        self.assertTrue(item["text"].startswith("### Career assistant\n- Developed a local application"))
        self.assertEqual(item["text"].count("\n- "), 5)
        for excluded in ["http", "Technologies:", "development server", "Kubernetes", "200%"]:
            self.assertNotIn(excluded, item["text"])
        self.assertIn("github.com",item["source"])

    def test_real_agent_tool(self):
        import asyncio
        from agents.tool_context import ToolContext
        from app import tools
        result = asyncio.run(tools.skill_gap_check.on_invoke_tool(ToolContext(context=AppState("x"), tool_call_id="1", tool_name="skill_gap_check", tool_arguments="{}"), "{}"))
        self.assertIn("ERROR", result)


if __name__ == "__main__":
    unittest.main()
