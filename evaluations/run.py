"""Small synthetic regression benchmark. Use --live for LM Studio and tool routing."""
import argparse
import shutil
import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from unittest.mock import Mock

from app import analysis, config, llm, rag
from app.state import AppState


async def evaluate(live):
    cases = json.loads(Path(__file__).with_name("cases.json").read_text())
    if not live:
        llm.list_models = lambda: []
        llm.chat_json = Mock(side_effect=ConnectionError("Offline"))
    config.KB_DIR = config.DATA_DIR / "kb"
    shutil.copytree(config.ROOT / "examples/candidate", config.KB_DIR / "candidate")
    shutil.copytree(config.ROOT / "knowledge_base/interview", config.KB_DIR / "interview")
    config.CANDIDATE_NAME = ""
    kb = rag.KnowledgeBase()
    kb.build()
    tp = fp = fn = exact = hits = flagged = routed = 0
    times, reviews = [], []
    for i, case in enumerate(cases):
        start = perf_counter()
        role = analysis.extract_requirements(case["vacancy"])
        exact += {r["skill"] for r in role["requirements"]} == set(case["skills"])
        hits += case["source"] in [h["source"] for h in kb.search(case["query"], kb="candidate", k=5)]
        items = []
        for skill, expected in case["skills"].items():
            req = dict(skill=skill, kind="must", text=next(l for l in case["vacancy"].splitlines() if skill in l))
            item = analysis.check_requirement(req, kb.search, lambda: kb.all_chunks("candidate"))
            items.append(item)
            positive = item["verdict"] == "match"
            tp += positive and expected == "match"
            fp += positive and expected != "match"
            fn += not positive and expected == "match"
        times.append(round((perf_counter()-start)*1000, 1))
        if live:
            from app import agent
            agent.TOOLS = [t for t in agent.TOOLS if t.name in {"skill_gap_check", "interview_question", "search_knowledge_base"}]
            letter, warnings = analysis.write_cover_letter(role, {"items": items}, kb.search)
            flagged += bool(warnings)
            reviews.append(warnings)
            state = AppState(f"evaluation{i}", vacancy=role)
            events = []
            state.emit = events.append
            await agent.run_chat(state, case["message"])
            routed += next((e["name"] for e in events if e["type"] == "tool_call"), None) == case["tool"]
    n = len(cases)
    print(json.dumps(dict(cases=n, extraction_exact=exact/n, precision=tp/max(1,tp+fp),
        recall=tp/max(1,tp+fn), retrieval_recall_at_5=hits/n, analysis_ms=times,
        review_reasons=reviews, flagged_letter_rate=flagged/n if live else None, first_tool_accuracy=routed/n if live else None), indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    with TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        config.DATA_DIR = config.OUTPUT_DIR = Path(tmp)
        asyncio.run(evaluate(parser.parse_args().live))
