import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
os.environ["NO_BROWSER"] = "1"

import stubs
stubs.install()

from app import actions, analysis, config, github_import, learning, llm, rag
from app import vacancy as vac
from app.state import AppState

VACANCY_TEXT = ("Junior Python Developer at Acme. Requirements: Python, FastAPI, SQL, Docker, "
                "3+ years of commercial experience, Kubernetes is a plus. " * 3)

JSONLD_HTML = """<html><head><script type="application/ld+json">
{"@type":"JobPosting","title":"ML Engineer","hiringOrganization":{"name":"Acme"},
 "description":"<p>We need Python.</p><ul><li>PyTorch</li><li>Docker</li></ul>%s"}
</script></head><body>x</body></html>""" % ("<p>filler text for length. </p>" * 20)


def setUpModule():
    import shutil
    global sandbox, original
    sandbox = tempfile.TemporaryDirectory()
    original = config.KB_DIR, config.DATA_DIR, llm.list_models, config.CANDIDATE_NAME
    config.KB_DIR = Path(sandbox.name) / "kb"
    config.DATA_DIR = Path(sandbox.name)
    config.CANDIDATE_NAME = ""
    shutil.copytree(ROOT / "examples/candidate", config.KB_DIR / "candidate")
    shutil.copytree(ROOT / "knowledge_base/interview", config.KB_DIR / "interview")
    llm.list_models = lambda: []


def tearDownModule():
    config.KB_DIR, config.DATA_DIR, llm.list_models, config.CANDIDATE_NAME = original
    sandbox.cleanup()
    sys.modules.pop("agents", None)
    sys.modules.pop("app.tools", None)
    import app
    if hasattr(app, "tools"):
        del app.tools


class FakeLLM:
    def __init__(self):
        self.json_replies, self.chat_replies, self.calls = [], [], []

    def chat_json(self, system, user, expect=None, max_tokens=0):
        self.calls.append(("json", user[:60]))
        return self.json_replies.pop(0) if self.json_replies else {"verdict": "missing"}

    def chat(self, system, user, temperature=0.0, max_tokens=0):
        self.calls.append(("chat", user[:60]))
        return self.chat_replies.pop(0)


class Base(unittest.TestCase):
    def setUp(self):
        self.fake = FakeLLM()
        self._orig = (llm.chat, llm.chat_json, llm.list_models)
        llm.chat, llm.chat_json = self.fake.chat, self.fake.chat_json
        llm.list_models = lambda: ["qwen2.5-7b-instruct"]
        self.tmp = tempfile.TemporaryDirectory()
        self._out = config.OUTPUT_DIR
        config.OUTPUT_DIR = Path(self.tmp.name)

    def tearDown(self):
        llm.chat, llm.chat_json, llm.list_models = self._orig
        config.OUTPUT_DIR = self._out
        self.tmp.cleanup()


class JsonTests(unittest.TestCase):
    def test_extract_json_variants(self):
        self.assertEqual(llm.extract_json('Sure!\n```json\n{"a": 1}\n```'), {"a": 1})
        self.assertEqual(llm.extract_json('[1] note {"a": [2]}', expect=dict), {"a": [2]})
        with self.assertRaises(ValueError):
            llm.extract_json("no json here")


class VacancyTests(unittest.TestCase):
    def test_site_detection_and_ids(self):
        self.assertEqual(vac.detect_site("https://www.linkedin.com/jobs/view/123"), "linkedin")
        self.assertEqual(vac.detect_site("https://jobs.dou.ua/companies/x/vacancies/1/"), "dou")
        self.assertEqual(vac.detect_site("https://djinni.co/jobs/123-python/"), "djinni")
        self.assertEqual(vac.detect_site("https://www.work.ua/jobs/1234567/"), "workua")
        self.assertEqual(vac.linkedin_job_id("https://www.linkedin.com/jobs/view/python-dev-at-acme-3812345678?x=1"), "3812345678")
        self.assertEqual(vac.linkedin_job_id("https://www.linkedin.com/jobs/collections/?currentJobId=3811111111"), "3811111111")

    def test_jsonld_parse(self):
        r = vac.parse_html(JSONLD_HTML, "https://x", "other")
        self.assertEqual((r["title"], r["company"]), ("ML Engineer", "Acme"))
        self.assertIn("- PyTorch", r["text"])

    def test_generic_and_selector_parse(self):
        html = "<html><body><nav>menu</nav><h1>Data Engineer</h1><div class='job-post__description'>%s</div></body></html>" % ("Build pipelines with Python and SQL. " * 10)
        r = vac.parse_html(html, "https://djinni.co/jobs/1", "djinni")
        self.assertEqual(r["title"], "Data Engineer")
        self.assertIn("pipelines", r["text"])
        self.assertNotIn("menu", r["text"])

    def test_load_paths(self):
        with self.assertRaises(vac.VacancyError):
            vac.load_vacancy("hi")
        pasted = vac.load_vacancy(VACANCY_TEXT)
        self.assertEqual(pasted["source_type"], "pasted text")
        calls = []
        orig = vac.fetch_vacancy
        vac.fetch_vacancy = lambda u: calls.append(u) or {"text": "x"}
        try:
            vac.load_vacancy("please read https://djinni.co/jobs/1-a/ thanks")
        finally:
            vac.fetch_vacancy = orig
        self.assertEqual(calls, ["https://djinni.co/jobs/1-a/"])

    def test_blocked_site_gives_paste_hint(self):
        orig = vac._get
        def blocked(url):
            raise vac.VacancyError("The site blocked automatic access (HTTP 999).")
        vac._get = blocked
        try:
            with self.assertRaises(vac.VacancyError) as cm:
                vac.fetch_vacancy("https://www.linkedin.com/jobs/view/3812345678")
        finally:
            vac._get = orig
        self.assertIn("paste", str(cm.exception))


class KeywordTests(unittest.TestCase):
    def test_scan_and_aliases(self):
        found = analysis.scan_keywords("We use Python, JavaScript, GitHub and k8s; not Javascripty things.")
        for s in ("Python", "JavaScript", "Git", "Kubernetes"):
            self.assertIn(s, found)
        self.assertNotIn("Java", found)
        self.assertNotIn("REST API", analysis.scan_keywords("the rest of the team"))
        self.assertIn("fastapi", analysis.aliases_for("REST APIs"))

    def test_github_projects_requirement(self):
        res = analysis.check_requirement(
            {"skill": "Personal projects", "kind": "must",
             "text": "personal projects or a GitHub portfolio"}, lambda *a, **k: [])
        self.assertEqual((res["verdict"], res["method"]), ("match", "github-import"))
        mixed = analysis.check_requirement(
            {"skill": "Docker and personal projects", "kind": "must",
             "text": "Docker plus own projects"}, lambda *a, **k: [])
        self.assertNotEqual(mixed["method"], "github-import")


class RagTests(unittest.TestCase):
    def test_build_and_search(self):
        rag.KB = rag.KnowledgeBase()
        n = rag.KB.build()
        self.assertGreater(n, 40)
        self.assertIn("fallback", rag.KB.embedding_mode)
        cand = rag.KB.search("Docker and Git tools", kb="candidate", k=3)
        self.assertTrue(cand and all(c["kb"] == "candidate" for c in cand))
        self.assertTrue(any("Docker" in c["text"] for c in cand))
        iv = rag.KB.search("what is overfitting", kb="interview", k=3)
        self.assertTrue(all(c["kb"] == "interview" for c in iv))
        self.assertIn("overfitting", iv[0]["text"].lower())
        md_chunks = [c for c in rag.split_documents(rag.load_documents()) if c.metadata["ext"] == ".md"]
        self.assertTrue(all(c.page_content.startswith("[") for c in md_chunks))

    def test_interview_bank_format(self):
        total = 0
        for p in (ROOT / "knowledge_base" / "interview").glob("*.md"):
            text = p.read_text(encoding="utf-8")
            total += text.count("### Q:")
            self.assertEqual(text.count("### Q:"), text.count("**Key points:**"), p.name)
        self.assertGreaterEqual(total, 50)


README = """# My Project

[![Build](https://img.shields.io/b.svg)](https://ci) ![logo](logo.png)

<p align="center"><b>Great</b> tool</p>

## Features
- Fast **FastAPI** backend, see [docs](https://x.y/docs)
- Uses PyTorch

```bash
pip install secret-command
```
"""


class GithubTests(Base):
    def setUp(self):
        super().setUp()
        self._kb = config.KB_DIR
        config.KB_DIR = Path(self.tmp.name) / "kb"
        (config.KB_DIR / "candidate").mkdir(parents=True)
        self._api, self._text = github_import._api_json, github_import._get_text

    def tearDown(self):
        config.KB_DIR = self._kb
        github_import._api_json, github_import._get_text = self._api, self._text
        super().tearDown()

    def test_username_parsing(self):
        for value in ("example-dev", "@example-dev", "https://github.com/example-dev", "github.com/example-dev/repo"):
            self.assertEqual(github_import.parse_username(value), "example-dev")
        with self.assertRaises(github_import.GitHubError):
            github_import.parse_username("not a user!!")

    def test_clean_readme(self):
        out = github_import.clean_readme(README)
        for gone in ("shields.io", "logo.png", "<p", "secret-command", "https://x.y"):
            self.assertNotIn(gone, out)
        self.assertIn("**My Project**", out)
        self.assertIn("Fast **FastAPI** backend, see docs", out)
        self.assertLessEqual(len(github_import.clean_readme("word " * 2000)), github_import.MAX_README_CHARS)

    def test_import_writes_file(self):
        repos = [
            {"name": "alpha", "html_url": "https://github.com/u/alpha", "language": "Python", "topics": ["ml"],
             "pushed_at": "2026-05-01T00:00:00Z", "description": "Alpha thing", "fork": False, "default_branch": "main"},
            {"name": "forked", "fork": True, "pushed_at": "2026-06-01T00:00:00Z", "default_branch": "main"},
            {"name": "empty", "html_url": "u", "language": None, "pushed_at": "2025-01-01T00:00:00Z",
             "description": None, "fork": False, "default_branch": "main"},
        ]
        github_import._api_json = lambda path, params=None: repos
        github_import._get_text = lambda url: README if "/alpha/" in url and url.endswith("README.md") else None
        progress = []
        result = github_import.import_profile("https://github.com/u", progress=progress.append)
        self.assertEqual([i["name"] for i in result["imported"]], ["alpha"])
        self.assertEqual(result["skipped"], ["empty"])
        text = (config.KB_DIR / "candidate" / "github_projects.md").read_text(encoding="utf-8")
        self.assertIn("## alpha", text)
        self.assertIn("Main language: Python", text)
        self.assertIn("Uses PyTorch", text)
        self.assertNotIn("forked", text)
        self.assertTrue(progress)

    def test_nothing_to_import_and_resume_username(self):
        github_import._api_json = lambda path, params=None: []
        with self.assertRaises(github_import.GitHubError):
            github_import.import_profile("u")
        (config.KB_DIR / "candidate" / "resume.md").write_text("GitHub: github.com/someone", encoding="utf-8")
        self.assertEqual(github_import.username_from_resume(), "someone")


def search_stub(query, kb=None, k=4):
    return rag.KB.search(query, kb=kb, k=k)


class AnalysisTests(Base):
    def setUp(self):
        super().setUp()
        rag.KB = rag.KnowledgeBase()
        rag.KB.build()
        actions.search = search_stub

    def test_literal_and_semantic_and_missing(self):
        literal = analysis.check_requirement({"skill": "Docker", "kind": "must", "text": "Docker"}, search_stub)
        self.assertEqual((literal["verdict"], literal["method"]), ("match", "literal"))
        self.assertIn("Docker", literal["evidence"])

        self.fake.json_replies = [{"verdict": "match", "evidence": "Led a team of 40 engineers at Google", "reason": "x"}]
        fake_claim = analysis.check_requirement({"skill": "Team leadership", "kind": "must", "text": "lead teams"}, search_stub)
        self.assertEqual(fake_claim["verdict"], "missing")

        self.fake.json_replies = [{"verdict": "partial", "evidence": "Teamwork and ability to work with different people.", "reason": "soft skill"}]
        partial = analysis.check_requirement({"skill": "Collaboration", "kind": "nice", "text": "work in teams"}, search_stub)
        self.assertEqual((partial["verdict"], partial["method"]), ("partial", "semantic"))

        absent = analysis.check_requirement({"skill": "Kubernetes", "kind": "nice", "text": "Kubernetes"}, search_stub)
        self.assertEqual(absent["verdict"], "missing")

    def test_score(self):
        reqs = [{"skill": "Python", "kind": "must", "text": "Python"},
                {"skill": "Kubernetes", "kind": "must", "text": "Kubernetes"},
                {"skill": "Docker", "kind": "nice", "text": "Docker"}]
        report = analysis.skill_gap(reqs, search_stub)
        self.assertEqual(report["counts"], {"match": 2, "partial": 0, "missing": 1})
        self.assertEqual(report["score"], 60)
        self.assertIn("Match score", analysis.report_markdown(report, {"title": "T", "company": "C"}))

    def test_cover_letter_grounding_retry(self):
        report = {"items": [
            {"skill": "Python", "kind": "must", "verdict": "match", "evidence": "Programming languages: Python"},
            {"skill": "Kubernetes", "kind": "must", "verdict": "missing", "evidence": ""}]}
        bad = "Dear Hiring Team,\nI have 5 years of experience with Kubernetes and Python.\nAlex Example"
        good = "Dear Hiring Team,\nI build Python services and I am a final-year student.\nAlex Example"
        self.fake.chat_replies = [bad, good]
        letter, problems = analysis.write_cover_letter({"title": "Dev", "company": "Acme"}, report, search_stub)
        self.assertEqual(problems, [])
        self.assertNotIn("Kubernetes", letter)
        self.assertIn("alex@example.com", letter)
        self.assertEqual(len(self.fake.calls), 2)
        self.assertTrue(analysis.grounding_violations(bad, report))

    def test_interview_flow(self):
        qa = analysis.next_question("Python decorators", [], search_stub)
        self.assertTrue(qa and qa["reference"])
        qa2 = analysis.next_question("Python decorators", [qa["question"]], search_stub)
        self.assertNotEqual(qa["question"], qa2["question"])
        self.fake.json_replies = [{"score": 14, "covered": ["a"], "missing": ["b"], "tip": "t", "own_example": ""}]
        ev = analysis.evaluate_answer(qa, "my answer", search_stub)
        self.assertEqual(ev["score"], 10)


class ToolsSmokeTests(Base):
    def setUp(self):
        super().setUp()
        rag.KB = rag.KnowledgeBase()
        rag.KB.build()
        actions.search = search_stub

    def test_vacancy_tool_only_reads_supplied_urls(self):
        from unittest.mock import patch
        from agents import RunContextWrapper
        from app import tools
        ctx = RunContextWrapper(AppState(session_id="t"))
        url = "https://example.org/jobs/123"
        token = tools.vacancy_message.set("Review " + url)
        try:
            with patch.object(actions, "load_vacancy", return_value="OK") as load:
                self.assertIn("ERROR", tools.read_vacancy(ctx, url + "4"))
                self.assertIn("ERROR", tools.read_vacancy(ctx, "Localization and Perception Engineer at The Fourth Law"))
                self.assertIn("ERROR", tools.read_vacancy(ctx, VACANCY_TEXT))
                load.assert_not_called()
                self.assertEqual(tools.read_vacancy(ctx, url), "OK")
                load.assert_called_once_with(ctx.context, url)
        finally:
            tools.vacancy_message.reset(token)

    def test_full_flow(self):
        from agents import RunContextWrapper
        from app import tools
        state = AppState(session_id="t")
        events = []
        state.emit = events.append
        ctx = RunContextWrapper(state)

        self.fake.json_replies = [{"title": "Junior Python Developer", "company": "Acme", "seniority": "junior",
                                   "requirements": [{"skill": "Python", "kind": "must", "text": "Python"},
                                                    {"skill": "Docker", "kind": "must", "text": "Docker"},
                                                    {"skill": "3+ years experience", "kind": "must", "text": "3+ years"}]}]
        token = tools.vacancy_message.set(VACANCY_TEXT)
        try:
            out = tools.read_vacancy(ctx, VACANCY_TEXT)
        finally:
            tools.vacancy_message.reset(token)
        self.assertIn("Vacancy loaded: Junior Python Developer", out)
        self.assertIn("Kubernetes", [r["skill"] for r in state.vacancy["requirements"]])

        self.assertTrue(tools.skill_gap_check(ctx).startswith("**Match score"))
        self.fake.chat_replies = ["Dear Hiring Team,\nI work with Python and Docker.\nAlex Example"]
        out = tools.cover_letter_saver(ctx, "")
        self.assertIn("Cover letter saved", out)
        self.assertEqual(len(list(Path(self.tmp.name).glob("*.txt"))), 1)

        self.assertIn("Interview question", tools.interview_question(ctx, "Python"))
        self.fake.json_replies = [{"score": 6, "covered": [], "missing": [], "tip": "", "own_example": ""}]
        self.assertIn("Score: 6/10", tools.evaluate_answer(ctx, "answer"))
        self.assertIn("ERROR", tools.evaluate_answer(ctx, "answer"))
        self.assertIn("Docker", tools.search_knowledge_base(ctx, "docker", "candidate"))
        self.assertEqual(state.public()["interview"]["scores"], [6])
        kinds = {e["type"] for e in events}
        self.assertTrue({"tool_call", "tool_output", "progress"} <= kinds)

    def test_errors_do_not_crash(self):
        from agents import RunContextWrapper
        from app import tools
        state = AppState(session_id="t2")
        ctx = RunContextWrapper(state)
        self.assertIn("ERROR", tools.skill_gap_check(ctx))
        self.assertIn("ERROR", tools.read_vacancy(ctx, "too short"))


YT_PAGE = ("<script>var ytInitialData = " + __import__("json").dumps({"contents": [{"videoRenderer": {
    "videoId": "abc123", "title": {"runs": [{"text": "Docker &amp; Compose Tutorial"}]},
    "ownerText": {"runs": [{"text": "Some Channel"}]}, "lengthText": {"simpleText": "1:02:03"}}},
    {"videoRenderer": {"videoId": "short1", "title": {"runs": [{"text": "short"}]}, "lengthText": {"simpleText": "0:45"}}},
    {"videoRenderer": {"videoId": "live1", "title": {"runs": [{"text": "live"}]}}}]}) + ";</script>")
DDG_PAGE = """<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fterraform&rut=x">Terraform intro</a>
<a class="result__a" href="https://www.youtube.com/watch?v=1">video</a>"""


class EmbeddingTests(Base):
    def test_lmstudio_embeddings_used_and_failure_reported(self):
        import requests
        calls = []
        hasher = rag.HashingEmbeddings(64)

        class Resp:
            status_code = 200
            def __init__(self, texts): self.texts = texts
            def json(self): return {"data": [{"index": i, "embedding": hasher.embed_query(t)} for i, t in enumerate(self.texts)]}

        orig_post, orig_list = requests.post, llm.list_models
        requests.post = lambda url, json=None, **kw: calls.append((url, json["model"], json["encoding_format"])) or Resp(json["input"])
        llm.list_models = lambda: ["qwen2.5-7b-instruct", "text-embedding-nomic-embed-text-v1.5"]
        try:
            kb = rag.KnowledgeBase()
            kb.build()
            self.assertEqual(kb.embedding_mode, "LM Studio: text-embedding-nomic-embed-text-v1.5")
            self.assertTrue(calls and calls[0][0].endswith("/embeddings") and calls[0][2] == "float")
            self.assertTrue(kb.search("Docker", kb="candidate", k=2))

            class Bad:
                status_code = 500
                text = "model not loaded"
            requests.post = lambda *a, **k: Bad()
            kb2 = rag.KnowledgeBase()
            kb2.build()
            self.assertIn("fallback", kb2.embedding_mode)
            self.assertIn("model not loaded", kb2.embedding_note)
        finally:
            requests.post, llm.list_models = orig_post, orig_list


class AllChunksMixin:
    @staticmethod
    def all_candidate():
        return rag.KB.all_chunks("candidate")


class LanguageLevelTests(Base, AllChunksMixin):
    def setUp(self):
        super().setUp()
        rag.KB = rag.KnowledgeBase()
        rag.KB.build()

    def check(self, skill, text=""):
        return analysis.check_requirement({"skill": skill, "kind": "must", "text": text or skill},
                                          lambda *a, **k: [], self.all_candidate)

    def test_level_parsing(self):
        r = analysis.level_rank
        self.assertGreater(r("C1"), r("B2"))
        self.assertGreater(r("Advanced"), r("Upper-Intermediate"))
        self.assertEqual(r("Upper-Intermediate"), r("B2"))
        self.assertEqual(r("Intermediate"), r("B1"))
        self.assertGreater(r("B2+"), r("B2"))
        self.assertIsNone(r("good communication"))
        langs = analysis.candidate_languages("Languages: Ukrainian (mother tongue), English (C1).")
        self.assertEqual(langs["english"], (5.0, "C1"))
        self.assertEqual(langs["ukrainian"][0], 7.0)

    def test_c1_is_never_weak(self):
        for skill, text in [("English", "Upper-Intermediate or higher"), ("English B2", ""), ("English level", "B1 and above"),
                            ("English", "Good spoken and written English"), ("Advanced English", ""), ("Ukrainian", "native")]:
            res = self.check(skill, text)
            self.assertEqual(res["verdict"], "match", (skill, text, res["reason"]))
            self.assertNotIn("below", res["reason"])
        self.assertIn("C1", self.check("English", "B2")["evidence"])

    def test_higher_levels_and_unknown_language(self):
        self.assertEqual(self.check("English C2")["verdict"], "partial")
        self.assertEqual(self.check("English", "Proficient (C2)")["verdict"], "partial")
        self.assertEqual(self.check("Polish", "Polish B2")["verdict"], "missing")


class TechnologySynonymTests(Base, AllChunksMixin):
    def setUp(self):
        super().setUp()
        rag.KB = rag.KnowledgeBase()
        rag.KB.build()

    def check(self, skill, text="", search=lambda *a, **k: []):
        return analysis.check_requirement({"skill": skill, "kind": "must", "text": text or skill}, search, self.all_candidate)

    def test_sql_and_databases(self):
        for skill in ("SQL", "Relational databases", "Relational databases (PostgreSQL or MySQL)", "PostgreSQL", "Databases"):
            res = self.check(skill)
            self.assertEqual(res["verdict"], "match", (skill, res))
            self.assertRegex(res["evidence"], r"PostgreSQL|MySQL")

    def test_docker_even_when_retrieval_misses_it(self):
        for skill in ("Docker", "Containerization (Docker)", "Containers"):
            self.assertEqual(self.check(skill)["verdict"], "match", skill)

    def test_multi_skill_requirements(self):
        self.assertEqual(self.check("Docker and Kubernetes")["verdict"], "partial")
        self.assertEqual(self.check("Docker or Kubernetes")["verdict"], "match")
        both = self.check("Docker and Kubernetes")
        self.assertIn("not found: Kubernetes", both["reason"])

    def test_years_are_not_invented(self):
        res = self.check("Python", "3+ years of commercial Python experience")
        self.assertEqual(res["verdict"], "partial")
        self.assertIn("3+ years", res["reason"])


class LearningTests(Base):
    def test_catalog_quality(self):
        topics = learning.load_catalog()
        self.assertGreaterEqual(len(topics), 40)
        names = [t["topic"] for t in topics]
        self.assertEqual(len(names), len(set(names)))
        for t in topics:
            self.assertTrue(t["resources"], t["topic"])
            for r in t["resources"]:
                self.assertTrue(r["url"].startswith("https://"), r)
                self.assertIn(r["type"], learning.TYPE_LABEL)

    def test_resolve_topic(self):
        self.assertEqual(learning.resolve_topic("Docker")["topic"], "Docker")
        self.assertEqual(learning.resolve_topic("PostgreSQL")["topic"], "PostgreSQL")
        self.assertEqual(learning.resolve_question("Machine Learning", "What is overfitting and how can you reduce it?")["topic"], "Machine Learning")
        self.assertEqual(learning.resolve_question("LLMs, RAG and agents", "What is RAG and why use it?")["topic"], "RAG")
        self.assertEqual(learning.resolve_question("behavioral", "Tell me about yourself.")["topic"], "Behavioral interview skills")
        self.assertIsNone(learning.resolve_topic("3+ years of experience"))

    def test_collect_topics_ranking(self):
        report = {"items": [
            {"skill": "Kubernetes", "kind": "nice", "verdict": "missing"},
            {"skill": "Docker", "kind": "must", "verdict": "missing"},
            {"skill": "React", "kind": "must", "verdict": "partial"},
            {"skill": "3+ years of experience", "kind": "must", "verdict": "missing"},
            {"skill": "Python", "kind": "must", "verdict": "match"}]}
        weak = [{"category": "Python", "question": "What is the GIL?", "score": 3}]
        topics = learning.collect_topics(report, weak, [])
        labels = [t["label"] for t in topics]
        self.assertEqual(labels[0], "Docker")
        self.assertIn("Kubernetes", labels)
        self.assertNotIn("3+ years of experience", labels)
        weak_topic = [t for t in topics if t["label"] == "Async programming"]
        self.assertTrue(weak_topic and "Weak mock-interview answer" in weak_topic[0]["reasons"][0])
        asked = learning.collect_topics(None, [], ["Terraform"])
        self.assertEqual((asked[0]["label"], asked[0]["entry"]), ("Terraform", None))

    def test_parsers(self):
        videos = learning.parse_youtube_results(YT_PAGE)
        self.assertEqual(len(videos), 1)
        self.assertEqual(videos[0]["url"], "https://www.youtube.com/watch?v=abc123")
        self.assertEqual(videos[0]["title"], "Docker & Compose Tutorial")
        arts = learning.parse_ddg_results(DDG_PAGE)
        self.assertEqual([a["url"] for a in arts], ["https://example.com/terraform"])

    def test_plan_with_dead_links_and_fallbacks(self):
        orig = (learning.link_alive, learning.youtube_videos, learning.web_articles)
        learning.link_alive = lambda url: False if "w3schools" in url else None
        learning.youtube_videos = lambda topic, n=2: [{"type": "video", "source": "youtube", "title": "V", "url": "https://youtu.be/x", "note": "C"}]
        learning.web_articles = lambda topic, n=2: []
        try:
            plan = learning.build_plan(learning.collect_topics(None, [], ["Python", "Terraform"]))
        finally:
            learning.link_alive, learning.youtube_videos, learning.web_articles = orig
        py = plan[0]["resources"]
        self.assertFalse(any("w3schools" in r["url"] for r in py))
        self.assertTrue(any(r["type"] == "video" for r in py))
        tf = plan[1]["resources"]
        self.assertTrue(all(r["source"] in ("youtube", "web", "search") for r in tf))
        self.assertIn("duckduckgo.com", " ".join(r["url"] for r in tf))
        md = learning.plan_markdown(plan, "Dev")
        self.assertIn("### Python", md)

    def test_offline_plan_still_has_links(self):
        plan = learning.build_plan(learning.collect_topics(None, [], ["Docker"]), online=False)
        self.assertTrue(any("roadmap.sh/docker" in r["url"] for r in plan[0]["resources"]))


class LearningFlowTests(Base):
    def setUp(self):
        super().setUp()
        rag.KB = rag.KnowledgeBase()
        rag.KB.build()
        actions.search = search_stub
        self._learn_orig = (learning.link_alive, learning.youtube_videos, learning.web_articles)
        learning.link_alive = lambda url: None
        learning.youtube_videos = lambda topic, n=2: []
        learning.web_articles = lambda topic, n=2: []

    def tearDown(self):
        learning.link_alive, learning.youtube_videos, learning.web_articles = self._learn_orig
        super().tearDown()

    def test_low_interview_score_tracks_topic_and_links(self):
        state = AppState(session_id="w")
        qa = analysis.next_question("overfitting", [], search_stub)
        self.assertTrue(qa["category"])
        state.current_question = qa
        self.fake.json_replies = [{"score": 3, "covered": [], "missing": ["x"], "tip": "t", "own_example": ""}]
        out = actions.grade_answer(state, "I do not know")
        self.assertIn("Study next", out)
        self.assertIn("](https://", out)
        self.assertEqual(state.weak_topics[0]["score"], 3)
        plan_md = actions.make_learning_plan(state, "")
        self.assertIn("Weak mock-interview answer", plan_md)
        self.assertTrue(state.learning_plan)
        self.assertIsNotNone(state.public()["learning_plan"])

    def test_plan_requires_input(self):
        self.assertIn("ERROR", actions.make_learning_plan(AppState(session_id="e"), ""))
        ok = actions.make_learning_plan(AppState(session_id="e2"), "Docker, Terraform")
        self.assertIn("### Docker", ok)
        self.assertIn("### Terraform", ok)

    def test_good_candidate_needs_nothing(self):
        state = AppState(session_id="g")
        state.gap_report = {"items": [{"skill": "Python", "kind": "must", "verdict": "match"}]}
        self.assertIn("Nothing to study", actions.make_learning_plan(state, ""))

    def test_tool_wrapper(self):
        from agents import RunContextWrapper
        from app import tools
        state = AppState(session_id="tw")
        out = tools.learning_resources(RunContextWrapper(state), "Docker")
        self.assertIn("roadmap.sh/docker", out)


if __name__ == "__main__":
    unittest.main()
