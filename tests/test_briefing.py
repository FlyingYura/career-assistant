import unittest
from unittest.mock import patch, MagicMock
from app import briefing as b, job_search
from app.state import AppState


def listing(source, title="Junior Python", company="Example", years=0):
    url = "https://jobs.dou.ua/companies/example/vacancies/1/" if source == "DOU" else "https://djinni.co/jobs/2-python/"
    return dict(url=url, title=title, company=company, years=years, description="Python Docker",
                date=b.today().isoformat(), source=source, salary="$1500", ceiling=1500, location="Kyiv",
                cities=["Kyiv"], remote=True, formats=["Remote"], employment=["Full-time"], english="B2")


class BriefingTests(unittest.TestCase):
    def setUp(self):
        self.s = AppState("test", profile=dict(years=0, city="Lviv", include_remote=True),
                          preferences=dict(portfolio=False, manualCategory="Python"))
        for p in (patch.object(b.storage, "save"),
                  patch.object(job_search, "portfolio_skills", return_value={"manual": [], "github": [], "resume": []}),
                  patch.object(job_search, "fetch",
                  side_effect=lambda source, *_: [listing(source)])):
            p.start()
            self.addCleanup(p.stop)

    def change(self, action, **fields):
        b.change(self.s, b.Request(session_id="test", action=action, **fields))

    def test_deduplicate_and_snooze(self):
        self.change("scan")
        first = b.view(self.s)
        self.assertEqual((first["matches"], first["sample"]), (1, 1))
        self.assertIn(("Docker", 1), first["skills"])
        key = first["items"][0]["key"]
        self.change("snooze", key=key)
        self.change("scan")
        self.assertFalse(b.view(self.s)["items"])
        with patch.object(b, "now", return_value=b.now()+86401):
            self.assertEqual(b.view(self.s)["matches"], 1)
        self.change("dismiss", key=key)
        self.assertFalse(b.view(self.s)["matches"])
        self.change("restore")
        self.assertEqual(b.view(self.s)["matches"], 1)
        self.s.add(dict(title="Junior Python", url=first["items"][0]["url"]+"?ref=search"))
        self.assertFalse(b.view(self.s)["matches"])

    def test_stale_results_wait_for_refresh(self):
        self.change("scan")
        self.s.preferences["words"] = "Rust"
        self.assertTrue(b.view(self.s)["stale"])
        self.assertEqual(b.view(self.s)["matches"], 0)
        self.change("scan")
        self.assertFalse(b.view(self.s)["stale"])
        self.assertEqual(b.view(self.s)["matches"], 0)

    def test_filters_and_unbiased_sample(self):
        self.s.profile["salary"] = 2000
        self.change("scan")
        self.assertEqual(b.view(self.s)["sample"], 1)
        self.assertFalse(b.view(self.s)["matches"])
        self.s.profile["salary"] = 0
        self.s.profile["include_remote"] = False
        self.change("scan")
        self.assertFalse(b.view(self.s)["matches"])
        self.s.profile["include_remote"] = True
        with patch.object(job_search, "fetch", side_effect=lambda source,*_: [listing(source,"Lead Python",years=5)]):
            self.change("scan")
        self.assertFalse(b.view(self.s)["matches"])

    def test_scheduled_refresh_and_failure_preserves_snapshot(self):
        with patch.object(b,"scan",wraps=b.scan) as scan:
            b.refresh(self.s, scheduled=True)
            scan.assert_not_called()
            self.change("settings", hours=6)
            b.refresh(self.s, scheduled=True)
            b.refresh(self.s, scheduled=True)
            self.assertEqual(scan.call_count, 1)
            self.assertEqual(self.s.watch["next"]-self.s.watch["last"], 21600)
        with patch.object(job_search, "fetch", side_effect=ValueError("offline")):
            self.change("scan")
        self.assertEqual(self.s.watch["error"], "offline")
        self.assertEqual(b.view(self.s)["matches"], 1)

    def test_closures_are_advisory(self):
        self.s.add(dict(title="Developer", url="https://djinni.co/jobs/8-other/"))
        with patch.object(b.requests, "get") as get:
            self.assertFalse(b.closed("https://example.org/jobs/8-other/"))
            get.assert_not_called()
            response = MagicMock(status_code=403)
            get.return_value.__enter__.return_value = response
            self.change("scan")
            self.assertEqual(self.s.watch["closed"], [])
            response.status_code=410
            self.change("scan")
        self.assertIn(self.s.active,self.s.watch["closed"])
        self.assertEqual(self.s.jobs[self.s.active]["stage"],"Saved")

    def test_personal_recommendations(self):
        self.s.add(dict(title="Developer"))
        self.s.jobs[self.s.active].update(reminder=b.today().isoformat(),
            tracking=dict(interview_date=b.today().isoformat()),report=dict(items=[dict(skill="Docker",verdict="missing")]))
        self.s.projects=[dict(name="Example",url="https://github.com/example/example",checks={"Docker":False})]
        self.s.history=[dict(topic="SQL",score=score) for score in [7,4]]
        self.change("settings",muted=["deadlines"])
        data=b.view(self.s)
        self.assertEqual(data["due"],1)
        self.assertEqual(data["interviews"],1)
        self.assertEqual({i["kind"] for i in data["items"]},{"interviews","learning","projects"})
        self.assertFalse(b.view(AppState("other"))["items"])
    def test_coaching_requires_repeated_evidence_and_stops_after_improvement(self):
        self.s.history = [dict(topic="Python",score=score,missing=["Tests","Tests"]) for score in [4,6]]
        item = b.view(self.s)["items"][0]
        self.assertEqual(item["repeated"],["Tests"])
        self.assertEqual(item["below"],2)
        self.change("snooze",key=item["key"])
        self.assertFalse(b.view(self.s)["items"])
        self.change("restore")
        self.s.history.append(dict(topic="Python",score=8))
        self.assertFalse(b.view(self.s)["items"])

    def test_coaching_only_recommends_unsent_roles_with_verified_matches(self):
        self.s.add(dict(title="Engineer"))
        job = self.s.jobs[self.s.active]
        job["report"] = dict(score=82,items=[dict(skill="SQL",verdict="match")])
        self.assertEqual(b.view(self.s)["items"][0]["evidence"],["SQL"])
        self.change("settings",muted=["coaching"])
        self.assertFalse(b.view(self.s)["items"])
        self.change("settings",muted=[])
        job["stage"] = "Applied"
        self.assertFalse(b.view(self.s)["items"])
