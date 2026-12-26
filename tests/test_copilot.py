import unittest
from unittest.mock import patch
from app import copilot, workflow
from app.state import AppState


class Workflows(unittest.TestCase):
    def setUp(self):
        self.state = AppState("a")
        self.state.add(dict(title="Engineer", requirements=[dict(skill="SQL", kind="must")]))
        self.state.history.append(dict(job=self.state.active, score=4, topic="SQL",
                                       question="Index?", missing=["cost"]))

    def command(self, action, **data):
        workflow.execute(self.state, workflow.Command(session_id="a", thread=self.state.chat_id,
                                                       action=action, **data))

    def start(self, kind):
        self.command("flow", topic=kind)
        return self.state.transcript[-1]["flow"]

    def step(self, flow):
        self.command("advance", flow_id=flow["id"], step=flow["step"])

    def test_memory_edit_and_delete(self):
        self.command("memory", text="Slow pace")
        key = next(iter(self.state.memories))
        self.command("reset")
        self.assertIn("Slow pace", copilot.context(self.state))
        self.assertNotIn("Slow pace", copilot.context(AppState("other")))
        self.command("memory", flow_id=key, text="Hands on")
        self.assertNotIn("Slow pace", copilot.context(self.state))
        self.command("memory", flow_id=key)
        self.assertFalse(self.state.memories)

    def test_checkpoint_retry_cancel_and_isolation(self):
        f = self.start("weekly")
        with patch.object(copilot, "advance", side_effect=ValueError("offline")):
            with self.assertRaises(ValueError):
                self.step(f)
        self.assertEqual(f["step"], 0)
        self.step(f)
        with self.assertRaises(ValueError):
            self.command("advance", flow_id=f["id"], step=0)
        self.step(f)
        self.assertEqual(f["weakest"], "SQL")
        self.command("cancel_flow", flow_id=f["id"], step=2)
        with self.assertRaises(ValueError):
            self.step(f)
        second = self.start("weak")
        self.command("reset")
        with self.assertRaises(ValueError):
            self.step(second)

    def test_preview_and_apply_once(self):
        self.state.gap_report = dict(items=[])
        self.command("add_topic", topic="Docker")
        self.command("add_topic", topic="Docker")
        self.assertEqual(len(self.state.learning_plan), 1)
        original = self.state.learning_plan
        f = self.start("plan")
        self.step(f)
        self.step(f)
        self.assertIs(original, self.state.learning_plan)
        self.command("accept", flow_id=f["id"], topic="plan", step=2)
        self.assertIs(self.state.learning_plan, f["plan"])
        with self.assertRaises(ValueError):
            self.command("accept", flow_id=f["id"], topic="plan", step=2)

    def test_rank_one_checkpoint_per_role(self):
        self.state.gap_report = dict(score=75, items=[])
        self.state.add(dict(title="Other"))
        self.state.gap_report = dict(score=85, items=[])
        f = self.start("rank")
        self.step(f)
        self.assertEqual(len(f["reports"]), 1)
        self.step(f)
        self.step(f)
        self.assertEqual(f["roles"][0], self.state.active)
        self.assertEqual(f["step"], len(f["steps"]))

    def test_explicit_level_uses_discover_feed_in_both_word_orders(self):
        self.state.profile = dict(years=0, city="Lviv", salary=8000)
        def feed(source, category, window):
            if source != "DOU" or category != ".NET":
                return []
            return [dict(title=title, url=str(i), description="5 years of experience",
                         date="2026-12-25", cities=["Kyiv"], remote=i == 0, ceiling=4000)
                    for i, title in enumerate(["Senior .NET Developer", "Sr. .NET Engineer",
                                               "Junior .NET Developer", "Lead .NET Engineer"])]

        with patch.object(copilot.job_search, "fetch", side_effect=feed):
            for query, expected in [("find senior .NET jobs", ["0", "1"]),
                                    ("find .net senior jobs", ["0", "1"]),
                                    ("find remote senior dotnet jobs", ["0"]),
                                    ("find .NET lead jobs", ["3"])]:
                with self.subTest(query=query):
                    f = self.start("hunt")
                    f["query"] = query
                    self.step(f)
                    self.step(f)
                    self.assertEqual([j["url"] for j in f["listings"]], expected)
        self.assertEqual(self.state.profile, dict(years=0, city="Lviv", salary=8000))

    def test_personalized_hunts_keep_profile_limits(self):
        self.state.profile = dict(years=0, city="Lviv")
        with patch.object(copilot.job_search, "discover",
                          return_value=dict(feeds=[dict(available=True)], jobs=[])) as search:
            for query in ("Find .NET jobs", "Find senior .NET jobs matching my profile", "Job hunt"):
                f = self.start("hunt")
                f["query"] = query
                self.step(f)
                self.assertTrue(search.call_args.args[0].portfolio)
                self.assertEqual(search.call_args.args[1], self.state.profile)

    def test_job_hunt(self):
        f = self.start("hunt")
        f["query"] = "Find remote junior ML jobs"
        jobs = [dict(title="Junior ML", remote=True, url="https://example.com"),
                dict(title="Lead ML", remote=True), dict(title="Junior", remote=False)]
        with patch.object(copilot.job_search, "discover",
                          return_value=dict(feeds=[dict(available=True)], jobs=jobs)) as search:
            self.step(f)
            self.assertEqual(search.call_args.args[0].category, "AI/ML")
            self.step(f)
        self.assertEqual([j["title"] for j in f["listings"]], ["Junior ML"])
        self.assertEqual(len(self.state.jobs), 1)
