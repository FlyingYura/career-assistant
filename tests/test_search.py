import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app import job_search as search


class DiscoveryTests(unittest.TestCase):
    def test_experience_limits_before_ranking(self):
        rows = [
            ("LEAD Python Engineer", "", 0),
            ("Senior Python", "No experience required", None),
            ("Junior Python", "Minimum 6 months of experience", None),
            ("Junior Python", "Досвід роботи від 2 років", 0),
            ("Python Engineer", "3–5 years in Python", None),
            ("Python developer", "Several years of experience required", 0),
            ("Python Engineer", "", None),
            ("Junior Python", "Work with a senior mentor", None),
            ("Python Intern", "No experience needed", 0),
            ("Python", "Без досвіду", None),
        ]
        feed = [dict(title=title, description=body, years=years, url=str(i), date="2026-01-01")
                for i, (title, body, years) in enumerate(rows)]
        query = search.Search(portfolio=True, category="Python")
        with patch.object(search, "fetch", return_value=feed), patch.object(
                search, "profile", return_value={"resume": ["Python"], "github": []}), patch.object(
                search.matching, "similarities", return_value={}) as similarity:
            result = search.discover(query, {"years": 0})
            self.assertCountEqual([j["url"] for j in result["jobs"]], ["7", "8", "9"])
            self.assertEqual(set(similarity.call_args.args[1]), {"7", "8", "9"})
            result = search.discover(query, {"years": 1})
            self.assertNotIn("3", [j["url"] for j in result["jobs"]])
            manual = search.discover(search.Search(category="Python"), {"years": 0})
            self.assertEqual(len(manual["jobs"]), len(rows))
            self.assertEqual(manual["jobs"][2]["years"], 0.5)
            self.assertEqual(feed[3]["years"], 0)
        self.assertEqual(search.experience("two years of experience"), 2)
        self.assertEqual(search.experience("0-1 years of experience"), 0)
        self.assertEqual(search.experience("1.5 years of experience"), 1.5)

    def test_profile_city_and_remote_before_ranking(self):
        rows = [
            (["Київ (Україна)"], False, 0),
            (["Lviv", "Kiev"], False, 0),
            (["Kyivska oblast"], False, 0),
            (["Lviv"], False, 0),
            (["Lviv"], True, 0),
            ([], True, 0),
            ([], False, 0),
            (["Lviv"], True, 3),
        ]
        feed = [dict(url=str(i), title="Python Engineer", date="2026-01-01", description="",
                     cities=cities, remote=remote, years=years, formats=["Remote" if remote else "Hybrid"])
                for i, (cities, remote, years) in enumerate(rows)]
        query = search.Search(portfolio=True, category="Python")
        person = {"city": " Kyiv ", "years": 0}
        with patch.object(search, "fetch", return_value=feed), patch.object(
                search, "profile", return_value={"resume": ["Python"], "github": []}), patch.object(
                search.matching, "similarities", return_value={}) as similarity:
            def urls():
                return {job["url"] for job in search.discover(query, person)["jobs"]}
            self.assertEqual(urls(), {"0", "1"})
            person["include_remote"] = True
            self.assertEqual(urls(), {"0", "1", "4", "5"})
            self.assertEqual(set(similarity.call_args.args[1]), {"0", "1", "4", "5"})
            self.assertEqual(len(search.discover(search.Search(category="Python"), person)["jobs"]), 8)
            person["city"] = ""
            self.assertEqual(len(urls()), 7)

    def test_dou(self):
        feed = """<rss><channel><item>
        <title>AI Engineer в Example, $1200–2900, Київ, віддалено</title>
        <link>https://jobs.dou.ua/companies/example/vacancies/12/?utm_source=rss</link>
        <pubDate>Wed, 16 Dec 2026 18:04:10 +0200</pubDate>
        <description>&lt;p&gt;2+ years of Python experience&lt;/p&gt;</description>
        </item></channel></rss>"""
        row, = search.dou_jobs(feed.encode())
        self.assertEqual((row["company"], row["ceiling"], row["years"]), ("Example", 2900, 2))
        self.assertTrue(row["remote"])
        self.assertEqual(row["cities"], ["Київ"])
        self.assertEqual(row["formats"], ["Remote"])
        self.assertNotIn("?", row["url"])
        self.assertEqual(search.experience("досвід роботи від 3 років"), 3)
        self.assertIsNone(search.experience("Founded 8 years ago"))
        self.assertEqual(search.listing_fields("", "Upper-intermediate English", False)["english"], "B2")

    def test_djinni(self):
        post = dict(title="Python", url="https://djinni.co/jobs/123-role/", identifier=123,
                    jobLocation={"address":{"addressLocality":["Львів", "Київ"]}},
                    industry="fintech", employmentType="FULL_TIME",
                    hiringOrganization={"name": "Example"}, jobLocationType="TELECOMMUTE",
                    experienceRequirements={"monthsOfExperience": 18},
                    baseSalary={"currency": "USD", "value": {"maxValue": 3000, "unitText": "MONTH"}})
        post["@type"] = "JobPosting"
        entries = [post, dict(post, validThrough="2001-01-01")]
        page = '<div class="job-item" id="job-item-123"><div class="text-gray-800">Англійська - B2</div></div>'
        page += '<script type="application/ld+json">' + json.dumps(entries) + '</script>'
        row, = search.djinni_jobs(page.encode())
        stricter, = search.djinni_jobs(page.replace("Англійська", "3 роки · Англійська").encode())
        self.assertEqual(stricter["years"], 3)
        self.assertEqual((row["ceiling"], row["years"], row["remote"]), (3000, 1.5, True))
        self.assertEqual(row["cities"], ["Львів", "Київ"])
        self.assertEqual((row["english"],row["employment"],row["industry"]), ("B2",["Full-time"],"Fintech"))

    def test_local_ranking_and_partial_outage(self):
        def feed(source, category, window):
            if source == "DOU":
                raise search.requests.Timeout()
            return [dict(title=title, url=title, description="Python", date="2026-01-01")
                    for title in ("Developer", "PyTorch Engineer")]

        with tempfile.TemporaryDirectory() as folder, patch.object(search.config, "KB_DIR", Path(folder)), patch.object(search, "fetch", side_effect=feed) as fetch:
            path = Path(folder, "candidate")
            path.mkdir()
            query = search.Search(portfolio=True)
            self.assertFalse(search.discover(query)["jobs"])
            fetch.assert_not_called()
            (path / "resume.md").write_text("Python and machine learning\nPlanned Docker")
            (path / "github_projects.md").write_text("Built with PyTorch")
            result = search.discover(query)
            self.assertCountEqual(result["profile"]["resume"], ["Python", "Machine Learning"])
            self.assertEqual(result["profile"]["github"], ["PyTorch"])
            self.assertEqual(len(result["jobs"]), 2)
            self.assertEqual(result["jobs"][0]["title"], "PyTorch Engineer")
            self.assertEqual({call.args[1] for call in fetch.call_args_list}, {"AI/ML", "Python"})
            self.assertEqual(sum(not f["available"] for f in result["feeds"]), 2)
            fetch.reset_mock()
            result = search.discover(search.Search(portfolio=True, category="DevOps"))
            self.assertEqual([call.args[1] for call in fetch.call_args_list], ["DevOps", "DevOps"])
            self.assertIn("PyTorch", result["jobs"][0]["matches"])
