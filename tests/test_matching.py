import unittest
from unittest.mock import patch
from pydantic import ValidationError

from app import job_search, matching, projects, workflow
from app.state import AppState


class MatchingTests(unittest.TestCase):
    def test_repository_summary(self):
        paths = ["src/ui.tsx", "api.py", "tests/test_api.py", ".github/workflows/check.yml",
                 "README.md", "migrations/001.sql", "node_modules/ignore.tsx"]
        tree = dict(sha="abc", tree=[dict(type="blob", path=p) for p in paths])
        with patch.object(projects.gh, "_api_json", return_value=tree), \
                patch.object(projects.gh, "_get_text", return_value=""), \
                patch.object(projects.gh, "fetch_readme", return_value="Searches public job postings."):
            repo = projects.inspect("user", dict(name="demo", default_branch="main", pushed_at="today"))
        self.assertEqual(repo["languages"]["TypeScript"], 1)
        self.assertEqual(repo["summary"], "Searches public job postings.")
        self.assertFalse(repo["checks"]["Docker"])
        for key in ("Documentation", "Testing", "Database migrations", "CI/CD"):
            self.assertTrue(repo["checks"][key])

    def test_profile_validation_and_skip(self):
        state = AppState(session_id="one")
        with self.assertRaises(ValidationError):
            workflow.Command(session_id="one", action="profile", profile={"years": -1})
        workflow.execute(state, workflow.Command(session_id="one", action="skip_setup"))
        self.assertTrue(state.public()["onboarded"])
        workflow.execute(state, workflow.Command(session_id="one", action="profile",
                                                profile={"role": " Python ", "years": 0}))
        self.assertEqual(state.public()["profile"]["role"], "Python")
        self.assertEqual(state.profile["years"], 0)

    @patch.object(matching, "similarities", return_value={"one": .65, "two": .65})
    def test_score_excludes_unknown_requirements(self, mock):
        jobs = [dict(title="Python developer", description="Redis", url="one"),
                dict(title="Python developer", description="Redis", url="two", english="C1", years=3)]
        result = matching.rank(jobs, {"manual": ["Python"]}, {"english": "B1", "years": 0},
                               [], job_search.skills)
        self.assertEqual(set(result[0]["breakdown"]), {"Skills", "Portfolio relevance"})
        self.assertEqual(result[1]["breakdown"]["Experience"]["score"], 0)
        self.assertGreater(result[0]["rank"], result[1]["rank"])
        self.assertIn("Redis", result[0]["gaps"])

    @patch.object(matching, "similarities", return_value={"one": .73, "two": .1})
    def test_semantic_only(self, mock):
        jobs = [dict(url="one", title="Vision engineer", description="image classification"),
                dict(url="two", title="Bookkeeper", description="banking")]
        result = matching.rank(jobs, {"manual": ["PyTorch"]}, {}, [], job_search.skills)
        self.assertEqual([j["url"] for j in result], ["one"])
        self.assertEqual(result[0]["matches"], [])
