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

    def test_role_advice_uses_active_report_and_prioritizes_required_skills(self):
        self.state.gap_report = dict(score=40, items=[
            dict(skill="Vue", kind="nice", verdict="missing"),
            dict(skill="SQL", kind="must", verdict="partial", source="resume.md"),
            dict(skill="Python", kind="must", verdict="match", evidence="Built API", source="project.md"),
        ])
        active = self.state.active
        with patch.object(copilot.actions, "run_skill_gap", side_effect=AssertionError):
            flow = self.start("fit")
            self.step(flow)
            self.step(flow)
        self.assertIn("40%", flow["summary"][0])
        self.assertIn("SQL", flow["summary"][1])
        self.assertIn("resume.md", flow["summary"][1])
        self.assertIn("Vue", flow["summary"][2])
        self.assertIn("Built API", flow["summary"][3])
        self.assertEqual(self.state.active, active)

    def test_fit_updates_only_original_role_when_selection_changes(self):
        original = self.state.active
        f = self.start("fit")
        self.state.add(dict(title="Another role", requirements=[]))
        report = dict(score=100, items=[dict(skill="SQL", kind="must", verdict="match")])
        def check(draft):
            draft.gap_report = report
        with patch.object(copilot.actions, "run_skill_gap", side_effect=check):
            self.step(f)
            self.step(f)
        self.assertIsNone(self.state.gap_report)
        self.assertEqual(self.state.jobs[original]["report"], report)
        self.assertIn("cover every", f["summary"][1])

    def test_fit_without_requirements_does_not_invent_a_score(self):
        self.state.vacancy["requirements"] = []
        flow = self.start("fit")
        self.step(flow)
        self.step(flow)
        self.assertIn("No requirements", flow["summary"][0])
        self.assertNotIn("report", flow)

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

    def test_explicit_city_overrides_profile_and_matches_local_names(self):
        self.state.profile = dict(years=0, city="Kyiv", include_remote=True)
        jobs = [
            dict(title="Senior AI Engineer", cities=["Львів"], url="lv", remote=False),
            dict(title="Senior ML Engineer", cities=["Kyiv"], url="ky", remote=True),
            dict(title="Junior AI Engineer", cities=["Lviv"], url="jr", remote=False),
        ]
        with patch.object(copilot.job_search, "discover",
                          return_value=dict(feeds=[dict(available=True)], jobs=jobs)) as search:
            f = self.start("hunt")
            f["query"] = "find a senior ml/ai job in lviv"
            self.step(f)
            self.step(f)
            self.assertEqual(search.call_args.args[0].category, "AI/ML")
            self.assertFalse(search.call_args.args[0].portfolio)
            self.assertEqual([j["url"] for j in f["listings"]], ["lv"])
            self.assertEqual(self.state.profile["city"], "Kyiv")

    def test_follow_up_replaces_only_requested_filters(self):
        def hunt(query, previous=""):
            self.command("flow", topic="hunt", text=query, flow_id=previous)
            flow = self.state.transcript[-1]["flow"]
            self.step(flow)
            self.step(flow)
            return flow
        jobs = [dict(title="Junior .NET", url="local", cities=["Lviv"], remote=True),
                dict(title="Junior .NET", url="other", cities=["Kyiv"], remote=True)]
        feeds = [dict(available=True), dict(available=False, source="Djinni")]
        with patch.object(copilot.job_search, "discover", return_value=dict(feeds=feeds, jobs=jobs)):
            first = hunt("Find senior .NET jobs in Kyiv")
            remote = hunt("Only remote", first["id"])
            city = hunt("What about Lviv?", remote["id"])
            junior = hunt("Junior instead", city["id"])
            self.assertEqual([j["url"] for j in junior["listings"]], ["local"])
            self.assertEqual(junior["criteria"]["mode"], "Remote")
            self.assertEqual(first["criteria"]["cities"], ["kyiv"])
            self.assertIn("Djinni", " ".join(junior["summary"]))
            self.state.chat_id = "another"
            with self.assertRaisesRegex(ValueError, "context changed"):
                hunt("Only remote", junior["id"])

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
    def test_pipeline_ranks_without_mutating_workspace(self):
        active = self.state.active
        listings = [dict(title="Role " + str(i), company="Acme",
                         url=f"https://djinni.co/jobs/{i}-python/", remote=True)
                    for i in range(1, 6)]
        def load(url, emit):
            if "/1-" in url:
                raise copilot.VacancyError("Unavailable")
            return dict(title="Engineer", url=url, requirements=[dict(skill="SQL", kind="must")])
        def score(state):
            state.gap_report = dict(score=85 if "/3-" in state.vacancy["url"] else 45,
                                    items=[dict(skill="SQL", verdict="match")])
        with patch.object(copilot.job_search, "discover", return_value=dict(
                feeds=[dict(available=True)], jobs=listings)), patch.object(
                copilot.analysis, "load_and_extract", side_effect=load) as read, patch.object(
                copilot.actions, "run_skill_gap", side_effect=score), patch.object(
                workflow, "tailor", side_effect=ValueError("Missing résumé")):
            f = self.start("pipeline")
            while f["step"] < len(f["steps"]):
                self.step(f)
            self.assertEqual(read.call_count, 3)
        self.assertEqual(self.state.active, active)
        self.assertEqual(len(self.state.jobs), 1)
        self.assertEqual([item["score"] for item in f["comparison"]], [85,45])
        self.assertIn("Missing résumé", f["summary"])
        self.assertNotIn("resume", f)
        self.assertIn("Role 3", f["questions"][0]["question"])
        self.command("accept", flow_id=f["id"], step=f["step"], topic="winner")
        self.assertEqual(self.state.gap_report["score"],85)
        self.assertEqual(len(self.state.jobs), 2)
        with self.assertRaises(ValueError):
            self.command("accept", flow_id=f["id"], step=f["step"], topic="winner")

    def test_pipeline_empty_results_stop_without_generation(self):
        with patch.object(copilot.job_search,"discover",return_value=dict(
                feeds=[dict(available=True)],jobs=[])):
            f=self.start("pipeline")
            self.step(f)
            self.step(f)
            self.assertEqual(len(f["steps"]),f["step"])
            self.assertNotIn("winner", f)
