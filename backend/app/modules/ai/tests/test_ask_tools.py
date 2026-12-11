"""The read tools of Ask QA Pilot (REQ-078): each tool runs as the caller, returns only what that person could open by hand, tells the model
"not found" for another workspace's record, and is offered only to a role that holds its permission."""

import json
import re
import uuid
from pathlib import Path

import pytest

from app.core.permissions import Grant, Role, builtin_keys
from app.modules.ai.application import tools
from app.modules.ai.application.tools import ToolContext
from app.modules.ai.application.tools.base import RESULT_CHARS, serialise
from app.modules.ai.application.tools.read import TOOLS
from app.modules.bugs.tests.test_bugs_api import make_bug, make_project, set_bug
from app.modules.releases.tests.test_releases_api import make_release
from app.modules.testing.tests.test_runs_api import make_run, mark
from app.modules.testing.tests.test_suites_api import make_case, make_suite

O = "/api/v1/orgs"
ALL_ROLES = [r.value for r in Role]
CANARY = "CANARY-ORG-B-7731"


def ctx(db, tenant, role="qa_engineer") -> ToolContext:  # type: ignore[no-untyped-def]
    return ToolContext(db=db, org_id=tenant.org.id, user_id=tenant.users[Role(role)].id, role=Role(role))


def call(db, tenant, name, args=None, role="qa_engineer"):  # type: ignore[no-untyped-def]
    result = tools.dispatch(ctx(db, tenant, role), name, args or {})
    return result, json.loads(result.text)


@pytest.fixture()
def data(client, db, world):  # type: ignore[no-untyped-def]
    """Workspace A has a project, bugs, a release, a suite with cases and a run with a failed case; workspace B has the same kind of
    records, every text carrying a canary that must never show in A."""
    a, b = world.a, world.b
    project = make_project(client, a)
    critical = make_bug(client, a, project, title="Payment page crashes on submit", severity="critical", description="Crash after Pay")
    high = make_bug(client, a, project, title="Coupon is applied twice", severity="high")
    done = make_bug(client, a, project, title="Old typo in footer", severity="low")
    set_bug(db, done, status="closed")
    assert client.post(f"{O}/{a.org.id}/bugs/{critical['id']}/comments", json={"body": "Seen again on Safari"}, headers=a.h("developer")).status_code == 201
    release = make_release(client, a, project, name="WEB 2.4.0")
    assert client.post(f"{O}/{a.org.id}/releases/{release['id']}/bugs", json={"bug_ids": [critical["id"]]}, headers=a.h("qa_lead")).status_code == 200
    suite = make_suite(client, a, project)
    case = make_case(client, a, suite, title="Pay with a saved card")
    run = make_run(client, a, project, suite, name="Smoke run")
    assert mark(client, a, run, 0, "fail", note="Button did nothing", actual_result="Nothing happened").status_code == 200
    # workspace B
    theirs = make_project(client, b, key="SEC", name=f"Secret {CANARY}")
    bug_b = make_bug(client, b, theirs, title=f"Bug {CANARY}", severity="critical")
    suite_b = make_suite(client, b, theirs, name=f"Suite {CANARY}")
    case_b = make_case(client, b, suite_b, title=f"Case {CANARY}")
    run_b = make_run(client, b, theirs, suite_b, name=f"Run {CANARY}")
    make_run(client, b, theirs, suite_b, name=f"Second run {CANARY}")
    release_b = make_release(client, b, theirs, name=f"Release {CANARY}")
    return {"project": project, "critical": critical, "high": high, "done": done, "release": release, "case": case, "run": run,
            "bug_b": bug_b, "case_b": case_b, "run_b": run_b, "release_b": release_b}


# Each tool ----------------------------------------------------------------------------------------------------------------------------

def test_search_bugs_filters_and_returns_records(db, world, data) -> None:
    result, got = call(db, world.a, "search_bugs", {"open": True, "severity": ["critical"]})
    assert result.ok and got["total"] == 1 and [i["key"] for i in got["items"]] == [data["critical"]["key"]]
    assert [r.key for r in result.records] == [data["critical"]["key"]] and result.records[0].type == "bug"
    _, everything = call(db, world.a, "search_bugs", {})
    assert everything["total"] == 3
    _, open_only = call(db, world.a, "search_bugs", {"open": True})
    assert {i["key"] for i in open_only["items"]} == {data["critical"]["key"], data["high"]["key"]}
    _, by_text = call(db, world.a, "search_bugs", {"q": "coupon"})
    assert [i["key"] for i in by_text["items"]] == [data["high"]["key"]]
    _, limited = call(db, world.a, "search_bugs", {"limit": 1})
    assert limited["total"] == 3 and limited["shown"] == 1


def test_search_bugs_by_project_key_and_an_unknown_key_is_not_found(db, world, data) -> None:
    assert call(db, world.a, "search_bugs", {"project": "web"})[1]["total"] == 3
    result, got = call(db, world.a, "search_bugs", {"project": "SEC"})  # the other workspace's project key
    assert not result.ok and got == {"error": "Not found."} and CANARY not in result.text


def test_search_bugs_never_returns_the_other_workspace(db, world, data) -> None:
    result, _ = call(db, world.a, "search_bugs", {"q": CANARY})
    assert CANARY not in result.text and result.records == ()
    assert call(db, world.b, "search_bugs", {"q": CANARY})[1]["total"] == 1  # their own data is theirs


def test_read_bug_gives_the_bug_and_its_latest_comments(db, world, data) -> None:
    result, got = call(db, world.a, "read_bug", {"ref": data["critical"]["key"].lower()})
    assert result.ok and got["key"] == data["critical"]["key"] and got["severity"] == "critical"
    assert got["description"] == "Crash after Pay" and got["comments_total"] == 1 and got["latest_comments"][0]["text"] == "Seen again on Safari"
    assert result.records[0].id == uuid.UUID(data["critical"]["id"])


def test_read_bug_of_another_workspace_is_not_found(db, world, data) -> None:
    for ref in (data["bug_b"]["key"], data["bug_b"]["id"], "NOPE-1", "not a key"):
        result, got = call(db, world.a, "read_bug", {"ref": ref})
        assert not result.ok and got == {"error": "Not found."} and result.records == (), ref
        assert CANARY not in result.text


def test_a_deleted_bug_is_not_found(client, db, world, data) -> None:
    assert client.delete(f"{O}/{world.a.org.id}/bugs/{data['high']['id']}", headers=world.a.h("qa_lead")).status_code == 204
    assert call(db, world.a, "read_bug", {"ref": data["high"]["key"]})[1] == {"error": "Not found."}
    assert data["high"]["key"] not in json.dumps(call(db, world.a, "search_bugs", {})[1]["items"])


def test_list_test_runs_and_read_run_results(db, world, data) -> None:
    result, got = call(db, world.a, "list_test_runs", {})
    assert [i["name"] for i in got["items"]] == ["Smoke run"] and result.records[0].type == "run"
    key = got["items"][0]["key"]
    result, res = call(db, world.a, "read_run_results", {"ref": key})
    assert res["run"] == key and res["matching"] == 1
    assert res["items"][0]["result"] == "fail" and res["items"][0]["note"] == "Button did nothing"
    _, everything = call(db, world.a, "read_run_results", {"ref": key, "result": ["pass", "fail", "blocked", "skipped", "untested"]})
    assert everything["matching"] >= 1


def test_runs_of_another_workspace_are_not_found(db, world, data) -> None:
    result, got = call(db, world.a, "list_test_runs", {"limit": 20})
    assert CANARY not in result.text and got["total"] == 1
    # workspace B has run R-2, workspace A only R-1: the key exists nowhere in A
    result, got = call(db, world.a, "read_run_results", {"ref": "R-2"})
    assert not result.ok and got == {"error": "Not found."}
    assert call(db, world.a, "read_run_results", {"ref": data["run_b"]["id"]})[1] == {"error": "Not found."}


def test_release_readiness_says_blocked_with_the_reason(db, world, data) -> None:
    result, got = call(db, world.a, "release_readiness", {"release": "2.4"})
    (item,) = got["items"]
    assert item["name"] == "WEB 2.4.0" and item["readiness"] == "blocked" and item["open_by_severity"]["critical"] == 1 and item["reasons"]
    assert result.records[0].type == "release"
    _, coming = call(db, world.a, "release_readiness", {})
    assert [i["name"] for i in coming["items"]] == ["WEB 2.4.0"]


def test_a_release_of_another_workspace_is_not_found(db, world, data) -> None:
    result, got = call(db, world.a, "release_readiness", {"release": "Release"})
    assert not result.ok and got == {"error": "Not found."} and CANARY not in result.text
    assert CANARY not in call(db, world.a, "release_readiness", {})[0].text


def test_dashboard_numbers_count_only_this_workspace(db, world, data) -> None:
    result, got = call(db, world.a, "dashboard_numbers", {})
    assert got["open_bugs"] == 2 and got["finished_bugs"] == 1 and got["open_by_severity"]["critical"] == 1 and CANARY not in result.text
    assert call(db, world.b, "dashboard_numbers", {})[1]["open_bugs"] == 1
    assert call(db, world.a, "dashboard_numbers", {"project": "SEC"})[1] == {"error": "Not found."}


def test_search_test_cases_finds_by_title_and_never_another_workspaces(db, world, data) -> None:
    result, got = call(db, world.a, "search_test_cases", {"q": "saved CARD"})
    assert [i["title"] for i in got["items"]] == ["Pay with a saved card"] and result.records[0].type == "case"
    assert call(db, world.a, "search_test_cases", {"q": CANARY})[1]["items"] == []
    assert call(db, world.a, "search_test_cases", {"q": "100%"})[1]["items"] == []  # a percent sign is text, not a wildcard
    assert call(db, world.b, "search_test_cases", {"q": CANARY})[1]["shown"] == 1


# Roles --------------------------------------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("role", ALL_ROLES)
@pytest.mark.parametrize("tool", [t.name for t in TOOLS])
def test_every_role_reads_with_every_tool_today(db, world, data, role, tool) -> None:
    """Every read permission is held by all five roles in this version, so every role gets all seven tools and each one works."""
    assert tool in {t.name for t in tools.available(Grant.builtin(Role(role)))}
    args = {"ref": data["critical"]["key"]} if tool == "read_bug" else {"ref": "R-1"} if tool == "read_run_results" else {}
    result, got = call(db, world.a, tool, args, role=role)
    assert result.ok, (tool, got)


@pytest.mark.parametrize(("tool", "permission"), [(t.name, t.permission) for t in TOOLS])
def test_a_role_without_the_permission_is_not_offered_the_tool_and_cannot_call_it(db, world, data, tool, permission) -> None:
    """The model never receives a tool the caller may not read (REQ-078): the list shrinks and a call by name is refused."""
    without = Grant(Role.VIEWER, builtin_keys(Role.VIEWER) - {permission})
    assert tool not in {t.name for t in tools.available(without)}
    assert tool in {t.name for t in tools.available(Grant.builtin(Role.ORG_ADMIN))}
    args = {"ref": data["critical"]["key"]} if tool == "read_bug" else {"ref": "R-1"} if tool == "read_run_results" else {}
    viewer = ToolContext(db=db, org_id=world.a.org.id, user_id=world.a.users[Role.VIEWER].id, role=without.role,
                         permissions=without.permissions)
    result = tools.dispatch(viewer, tool, args)
    assert not result.ok and json.loads(result.text) == {"error": "This tool is not available."} and result.records == ()
    assert call(db, world.a, tool, args, role="org_admin")[0].ok


def test_an_unknown_tool_and_bad_arguments_are_errors_for_the_model_not_for_the_person(db, world, data) -> None:
    assert call(db, world.a, "delete_bug", {"ref": "WEB-1"})[1] == {"error": "This tool is not available."}
    assert call(db, world.a, None, {})[1] == {"error": "This tool is not available."}
    assert call(db, world.a, "search_bugs", {"limit": 500})[1] == {"error": "The arguments are not valid."}
    assert call(db, world.a, "search_bugs", {"severity": ["urgent"]})[1] == {"error": "The arguments are not valid."}
    assert call(db, world.a, "read_bug", {})[1] == {"error": "The arguments are not valid."}


# The shape of the tools ---------------------------------------------------------------------------------------------------------------

def test_a_tool_calls_application_services_and_never_a_repository() -> None:
    """The risk named in the issue: a tool that reads a repository would skip the role and organization checks of its module."""
    source = "\n".join(p.read_text(encoding="utf-8") for p in Path(tools.__file__).parent.glob("*.py"))
    assert not re.search(r"^\s*from app\.modules\.\w+\.infrastructure", source, re.MULTILINE), "a tool imports a repository or a model"
    assert not re.search(r"^\s*import app\.modules\.\w+\.infrastructure", source, re.MULTILINE)


def test_tools_only_read() -> None:
    """Nothing in the tool package can write: no add, no commit, no delete, no update call."""
    source = "\n".join(p.read_text(encoding="utf-8") for p in Path(tools.__file__).parent.glob("*.py"))
    for forbidden in (".commit(", ".add(", ".delete(", "create_", "update_", "transition_", "link_"):
        assert forbidden not in source, forbidden


def test_a_long_result_loses_whole_items_from_the_end_and_stays_valid_json() -> None:
    items = [{"key": f"WEB-{n}", "title": "x" * 250} for n in range(80)]
    text = serialise({"total": 80, "items": items})
    assert len(text) <= RESULT_CHARS
    got = json.loads(text)
    assert got["truncated"] is True and 0 < len(got["items"]) < 80 and got["items"][0]["key"] == "WEB-0"
    assert "\n" not in serialise({"title": "line one\nline two"})  # a newline in user text can never start a new line of the block
