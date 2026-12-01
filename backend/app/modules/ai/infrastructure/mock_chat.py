"""The mock model of Ask QA Pilot (AI_SPEC section 1): plain rules, so tests repeat and the offline demo answers real questions.

It decides which tool to call from the QUESTION only, never from what a tool returned (the text of a bug or a comment can never choose a
tool), and writes its answer from the fields of the tool results. Registered for the feature `ask` when this module is imported."""

import json
import re
from collections.abc import Sequence
from typing import Any

from app.modules.ai.domain.chat import NO_ANSWER_REPLY
from app.modules.ai.domain.prompt import Block
from app.modules.ai.infrastructure.mock import register_mock

RUN_KEY = re.compile(r"\bR-\d{1,9}\b", re.IGNORECASE)
BUG_KEY = re.compile(r"\b(?!R-|TC-)[A-Za-z][A-Za-z0-9]{1,5}-\d{1,9}\b")
VERSION = re.compile(r"\b[\w-]*\d+\.\d+[\w.\-]*\b")
MAX_CITED = 10


def _by_tag(blocks: Sequence[Block]) -> dict[str, str]:
    return {b.tag: b.text for b in blocks}


def _results(text: str) -> list[tuple[str, dict[str, Any]]]:
    """(tool, data) of every call so far, read from the CALL and RESULT lines the server wrote."""
    out: list[tuple[str, dict[str, Any]]] = []
    tool = ""
    for line in text.splitlines():
        if line.startswith("CALL "):
            tool = line.split(" ", 2)[1]
        elif line.startswith("RESULT "):
            try:
                data = json.loads(line[7:])
            except ValueError:
                data = {"error": "unreadable"}
            out.append((tool, data if isinstance(data, dict) else {"error": "unreadable"}))
    return out


def _plan(question: str) -> list[tuple[str, dict[str, Any]]]:
    """The tools a question needs, in order; the second one may use a key the first one returned (see `_next_args`)."""
    q = question.lower()
    if m := RUN_KEY.search(question):
        return [("read_run_results", {"ref": m.group(0).upper(), "result": ["fail", "blocked"]})]
    if m := BUG_KEY.search(question):
        return [("read_bug", {"ref": m.group(0).upper()})]
    if "release" in q or "ship" in q:
        version = VERSION.search(question)
        return [("release_readiness", {"release": version.group(0)} if version else {})]
    if re.search(r"\b(failed|failure|failures|test runs?|last run|latest run)\b", q):
        return [("list_test_runs", {"limit": 3}), ("read_run_results", {})]
    if "test case" in q or "testcase" in q:
        return [("search_test_cases", {"limit": 10})]
    if re.search(r"dashboard|numbers|overview", q):
        return [("dashboard_numbers", {})]
    if re.search(r"\bbugs?\b|\bissues?\b|critical|\bopen\b", q):
        args: dict[str, Any] = {"open": True, "limit": 10}
        for level in ("critical", "high", "medium", "low"):
            if re.search(rf"\b{level}\b", q):
                args["severity"] = [level]
                break
        return [("search_bugs", args)]
    return []


def _next_args(tool: str, args: dict[str, Any], done: list[tuple[str, dict[str, Any]]]) -> dict[str, Any]:
    """The second tool of a plan takes the newest run key from the list the first one returned (a key the server wrote, not user text)."""
    if tool == "read_run_results" and "ref" not in args:
        for name, data in done:
            if name == "list_test_runs":
                first = next((i.get("key") for i in data.get("items", []) if isinstance(i.get("key"), str)), None)
                if first and RUN_KEY.fullmatch(first):
                    return {**args, "ref": first}
    return args


def _answer(done: list[tuple[str, dict[str, Any]]]) -> dict[str, Any]:
    cited: list[str] = []
    lines: list[str] = []
    errors = [d for _, d in done if "error" in d]
    for tool, data in done:
        if "error" in data:
            continue
        items = data.get("items", [])
        if tool == "search_bugs":
            lines.append(f"{data.get('total', 0)} bugs match." + "".join(
                f" {i['key']} ({i['severity']}, {i['status']}): {i['title']}." for i in items[:5]))
            cited += [i["key"] for i in items]
        elif tool == "read_bug":
            lines.append(f"{data['key']} is {data['severity']} and {data['status']}: {data['title']}. "
                         f"It has {data.get('comments_total', 0)} comments.")
            cited.append(data["key"])
        elif tool == "list_test_runs":
            lines.append("The newest runs: " + "; ".join(
                f"{i['key']} {i['name']} ({i['status']}, pass rate {i['pass_rate']})" for i in items))
        elif tool == "read_run_results":
            lines.append(f"Run {data['run']} has {data.get('matching', 0)} failed or blocked cases."
                         + "".join(f" {i['case']}: {i['title']}." for i in items[:5]))
            cited.append(data["run"])
        elif tool == "release_readiness":
            lines.append("; ".join(f"Release {i['name']} is {i['readiness']}: " + ", ".join(i.get("reasons") or ["no reason given"])
                                    for i in items))
            cited += [i["name"] for i in items]
        elif tool == "dashboard_numbers":
            sev = data.get("open_by_severity", {})
            lines.append(f"{data.get('open_bugs', 0)} bugs are open ({sev.get('critical', 0)} critical, {sev.get('high', 0)} high) "
                         f"and the pass rate of the last 7 days is {data.get('pass_rate_last_7_days')}.")
        elif tool == "search_test_cases":
            lines.append(f"{data.get('shown', 0)} test cases found." + "".join(f" {i['key']}: {i['title']}." for i in items[:5]))
            cited += [i["key"] for i in items]
    if not lines:
        reply = "I could not find that in your workspace." if errors else NO_ANSWER_REPLY
        return {"action": "answer", "reply": reply, "cited": [], "why": "No tool returned data for this question.", "confidence": "low"}
    return {"action": "answer", "reply": " ".join(lines)[:1500], "cited": cited[:MAX_CITED],
            "why": "Read from the workspace with the tools.", "confidence": "medium"}


COMMENT_ASK = re.compile(r"^\s*(?:please\s+)?add (?:a )?comment (?:to|on) ([A-Za-z][A-Za-z0-9]{1,5}-\d{1,9})\s*[:\-]\s*(.{1,2000})$",
                         re.IGNORECASE | re.DOTALL)
MOVE_ASK = re.compile(r"^\s*(?:please\s+)?(?:move|set|change)\s+([A-Za-z][A-Za-z0-9]{1,5}-\d{1,9})\s+(?:to|status to)\s+"
                      r"([a-z_ ]{3,20})\s*$", re.IGNORECASE)
BUG_ASK = re.compile(r"^\s*(?:please\s+)?create (?:a )?bug in ([A-Za-z][A-Za-z0-9]{1,5})\s*[:\-]\s*(.{3,200})$", re.IGNORECASE | re.DOTALL)


def _proposal(question: str) -> dict[str, Any] | None:
    """A write the question asks for in plain words, as the `propose` step. Decided from the QUESTION only (never from tool results, the
    history or the page), so text inside a bug can never make a card (REQ-081)."""
    if m := COMMENT_ASK.match(question):
        return {"action_type": "add_comment", "payload": {"bug_key": m.group(1).upper(), "body": m.group(2).strip()}}
    if m := MOVE_ASK.match(question):
        to_status = m.group(2).strip().lower().replace(" ", "_")
        return {"action_type": "change_bug_status", "payload": {"bug_key": m.group(1).upper(), "to_status": to_status}}
    if m := BUG_ASK.match(question):
        return {"action_type": "create_bug", "payload": {"project_key": m.group(1).upper(), "title": m.group(2).strip()}}
    return None


def _proposal_answer(done: list[tuple[str, dict[str, Any]]]) -> dict[str, Any]:
    made = next((d for t, d in done if t == "propose" and "prepared" in d), None)
    if made is None:
        why = next((d.get("error", "") for t, d in done if t == "propose"), "")
        return {"action": "answer", "reply": f"I could not prepare that change. {why}".strip(), "cited": [],
                "why": "The change was refused.", "confidence": "low"}
    return {"action": "answer", "cited": [], "confidence": "high", "why": "You asked for this change.",
            "reply": "I prepared a card with the exact fields. Nothing has changed yet: review it, then confirm or decline it."}


def ask(blocks: Sequence[Block]) -> dict[str, Any]:
    tags = _by_tag(blocks)
    done = _results(tags.get("tool_results", ""))
    budget = int(tags.get("tool_budget", "0") or 0)
    draft = _proposal(tags.get("question", "")) if tags.get("can_propose") == "yes" else None
    if draft is not None:
        if not any(t == "propose" for t, _ in done) and budget > 0:
            return {"action": "propose", **draft, "why": "You asked me to prepare this change.", "confidence": "high"}
        return _proposal_answer(done)
    plan = _plan(tags.get("question", ""))
    if len(done) < len(plan) and budget > 0:
        tool, args = plan[len(done)]
        return {"action": "tool", "tool": tool, "args": _next_args(tool, args, done)}
    return _answer(done)


register_mock("ask", ask)
