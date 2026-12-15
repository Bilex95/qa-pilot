"""API-150 filters (source, AI assisted, entity, q, dates, combined) and API-191 CSV export (REQ-111, REQ-112, I-45)."""

import csv
import io
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import insert

from app.modules.audit.application import service
from app.modules.audit.domain import csv_export
from app.modules.audit.infrastructure.models import AuditEvent

O = "/api/v1/orgs"


def put(db, org, **kw):  # type: ignore[no-untyped-def]
    e = AuditEvent(org_id=org.id, action=kw.pop("action", "bug.created"), **kw)
    db.add(e)
    db.flush()
    return e


def rows_of(response):  # type: ignore[no-untyped-def]
    return list(csv.reader(io.StringIO(response.text)))


def listing(client, world, query="", role="org_admin", tenant=None):  # type: ignore[no-untyped-def]
    t = tenant or world.a
    return client.get(f"{O}/{t.org.id}/audit-events{query}", headers=t.h(role))


# Filters ----------------------------------------------------------------------------------------------------------

def test_events_carry_the_source_the_key_prefix_and_the_tool(client, db, world) -> None:
    put(db, world.a.org, action="bug.created", source="mcp", api_key_prefix="qap_ab12", tool_name="create_bug")
    item = listing(client, world, "?source=mcp").json()["items"][0]
    assert (item["source"], item["api_key_prefix"], item["tool_name"], item["ai_assisted"]) == ("mcp", "qap_ab12", "create_bug", False)


def test_the_source_filter_separates_app_api_key_and_mcp(client, db, world) -> None:
    for source in ("ui", "api_key", "mcp", "mcp"):
        put(db, world.a.org, source=source)
    totals = {s: listing(client, world, f"?source={s}").json()["total"] for s in ("ui", "api_key", "mcp", "integration", "system")}
    assert totals == {"ui": 1, "api_key": 1, "mcp": 2, "integration": 0, "system": 0}


def test_an_unknown_source_is_a_422_in_the_error_envelope(client, world) -> None:
    r = listing(client, world, "?source=carrier-pigeon")
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_the_ai_assisted_filter_both_ways(client, db, world) -> None:
    put(db, world.a.org, ai_assisted=True)
    put(db, world.a.org, ai_assisted=False)
    assert listing(client, world, "?ai_assisted=true").json()["total"] == 1
    assert listing(client, world, "?ai_assisted=false").json()["total"] == 1
    assert listing(client, world, "").json()["total"] == 2


def test_the_entity_type_filter(client, db, world) -> None:
    put(db, world.a.org, entity_type="bug")
    put(db, world.a.org, entity_type="project")
    items = listing(client, world, "?entity_type=project").json()["items"]
    assert len(items) == 1 and items[0]["entity_type"] == "project"


def test_q_matches_action_entity_tool_and_data_and_treats_wildcards_as_text(client, db, world) -> None:
    put(db, world.a.org, action="bug.created", entity_id="BUG-4711", data={"title": "Checkout total is wrong"})
    put(db, world.a.org, action="bug.deleted", tool_name="delete_bug")
    put(db, world.a.org, action="label.created", data={"name": "100% sure"})
    assert listing(client, world, "?q=bug-4711").json()["total"] == 1  # case blind, entity id
    assert listing(client, world, "?q=checkout%20total").json()["total"] == 1  # event data
    assert listing(client, world, "?q=delete_bug").json()["total"] == 1  # tool name
    assert listing(client, world, "?q=100%25").json()["total"] == 1  # a percent sign is not a wildcard
    assert listing(client, world, "?q=%25").json()["total"] == 1
    assert listing(client, world, "?q=_").json()["total"] == 1  # an underscore is not "any character": only delete_bug holds one
    assert listing(client, world, "?q=nothing-like-this").json()["total"] == 0
    assert listing(client, world, "?q=" + "x" * 101).status_code == 422


def test_filters_combine(client, db, world) -> None:
    now = datetime.now(UTC)
    admin = world.a.users["org_admin"]
    put(db, world.a.org, action="bug.created", actor_id=admin.id, entity_type="bug", source="mcp", ai_assisted=True, created_at=now)
    put(db, world.a.org, action="bug.created", actor_id=admin.id, entity_type="bug", source="mcp", ai_assisted=False, created_at=now)
    put(db, world.a.org, action="bug.created", actor_id=admin.id, entity_type="bug", source="ui", ai_assisted=True, created_at=now)
    put(db, world.a.org, action="bug.created", actor_id=admin.id, entity_type="bug", source="mcp", ai_assisted=True,
        created_at=now - timedelta(days=30))
    q = f"?action=bug&actor_id={admin.id}&entity_type=bug&source=mcp&ai_assisted=true&from={(now - timedelta(days=1)).isoformat()}"
    r = listing(client, world, q.replace("+", "%2B"))
    assert r.status_code == 200 and r.json()["total"] == 1


def test_filtered_results_stay_paged(client, db, world) -> None:
    for _ in range(5):
        put(db, world.a.org, source="api_key")
    r = listing(client, world, "?source=api_key&page_size=2&page=3").json()
    assert (r["total"], len(r["items"]), r["page"]) == (5, 1, 3)


def test_a_filter_never_shows_another_workspace(client, db, world) -> None:
    put(db, world.b.org, source="mcp", ai_assisted=True, data={"title": "only in b"})
    for q in ("?source=mcp", "?ai_assisted=true", "?q=only%20in%20b", "?action=bug"):
        assert listing(client, world, q).json()["total"] == 0, q


# Export -----------------------------------------------------------------------------------------------------------

def export(client, world, query="", role="org_admin", tenant=None):  # type: ignore[no-untyped-def]
    t = tenant or world.a
    return client.get(f"{O}/{t.org.id}/audit-events/export{query}", headers=t.h(role))


def test_export_is_utf8_csv_with_a_header_iso_times_and_names(client, db, world) -> None:
    world.a.users["org_admin"].full_name = "Zoë Ångström"
    db.flush()
    at = datetime(2026, 3, 10, 22, 30, tzinfo=UTC)
    put(db, world.a.org, action="bug.created", actor_id=world.a.users["org_admin"].id, entity_type="bug", entity_id="BUG-1",
        source="mcp", api_key_prefix="qap_ab12", tool_name="create_bug", ai_assisted=True, data={"title": "Äpfel"}, created_at=at)
    r = export(client, world, "?action=bug.created")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv") and "utf-8" in r.headers["content-type"]
    assert r.headers["x-truncated"] == "false" and 'filename="audit-log.csv"' in r.headers["content-disposition"]
    header, row = rows_of(r)
    assert tuple(header) == csv_export.COLUMNS
    cells = dict(zip(header, row, strict=True))
    assert cells["time"] == "2026-03-10T22:30:00Z" and cells["actor"] == "Zoë Ångström" and cells["source"] == "mcp"
    got = (cells["ai_assisted"], cells["api_key_prefix"], cells["tool_name"], cells["entity_id"])
    assert got == ("true", "qap_ab12", "create_bug", "BUG-1")
    assert "Äpfel" in cells["details"]


def test_export_holds_the_filtered_rows_only(client, db, world) -> None:
    put(db, world.a.org, source="mcp", action="bug.created")
    put(db, world.a.org, source="ui", action="bug.deleted")
    got = rows_of(export(client, world, "?source=mcp"))
    assert [r[3] for r in got[1:]] == ["bug.created"]


def test_the_export_is_itself_audited_with_its_filters_and_row_count(client, db, world) -> None:
    put(db, world.a.org, source="mcp")
    export(client, world, "?source=mcp&q=x")
    event = listing(client, world, "?action=audit.exported").json()["items"][0]
    assert event["entity_type"] == "audit" and event["actor_name"]
    assert event["data"] == {"filters": {"source": "mcp", "q": "x"}, "rows": 0, "truncated": False}


def test_an_export_never_holds_its_own_event_so_the_file_matches_the_rows_count(client, db, world) -> None:
    put(db, world.a.org, source="ui", action="x.y")
    put(db, world.a.org, source="ui", action="x.y")
    for _ in range(2):  # the second run would also match the first run's event when `q` is found in its data
        got = rows_of(export(client, world, "?source=ui&q=x.y"))
    assert [r[3] for r in got[1:]].count("audit.exported") == 1  # the first run's event is history, this run's own is left out
    last = listing(client, world, "?action=audit.exported").json()["items"][0]
    assert last["data"]["rows"] == len(got) - 1  # the count the event records is the count the file holds


def test_a_formula_cell_is_prefixed_in_every_column_that_can_hold_one(client, db, world) -> None:
    world.a.users["org_admin"].full_name = "=HYPERLINK(\"http://evil\")"
    db.flush()
    put(db, world.a.org, action="bug.created", actor_id=world.a.users["org_admin"].id, entity_id="@SUM(1)", tool_name="+cmd|' /C calc'",
        api_key_prefix="-1+1", data={"title": "=1+1"}, entity_type="\tTAB")
    header, row = rows_of(export(client, world, "?action=bug.created"))
    cells = dict(zip(header, row, strict=True))
    for column in ("actor", "entity_id", "tool_name", "api_key_prefix", "entity_type"):
        assert cells[column].startswith("'"), column
    assert cells["actor"].startswith("'=HYPERLINK")
    assert cells["details"].startswith("{")  # JSON starts with a brace, so it is never read as a formula


@pytest.mark.parametrize("text", ["=1+1", "+1", "-1", "@a", "\tx", "\rx"])
def test_safe_cell_prefixes_every_formula_start(text: str) -> None:
    assert csv_export.safe_cell(text) == "'" + text


@pytest.mark.parametrize("text", ["plain", "", "a=b", "1-2", "'quoted"])
def test_safe_cell_leaves_other_text_alone(text: str) -> None:
    assert csv_export.safe_cell(text) == text


def test_the_export_holds_no_secret_even_one_that_reached_the_data(client, db, world) -> None:
    put(db, world.a.org, action="x.y", data={"note": "ok", "password": "hunter2-canary", "nested": {"api_token": "tok-canary", "keep": 1},
                                             "list": [{"secret": "s-canary", "fine": True}]})
    text = export(client, world, "?action=x.y").text
    assert "canary" not in text and "hunter2" not in text
    header, row = rows_of(export(client, world, "?action=x.y"))
    assert json.loads(dict(zip(header, row, strict=True))["details"]) == {"note": "ok", "nested": {"keep": 1}, "list": [{"fine": True}]}


def test_the_export_stops_at_the_cap_and_says_so(client, db, world, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(service, "MAX_ROWS", 3)
    for i in range(5):
        put(db, world.a.org, entity_id=f"E-{i}", created_at=datetime.now(UTC) - timedelta(minutes=i))
    r = export(client, world, "?action=bug.created")
    assert r.headers["x-truncated"] == "true" and len(rows_of(r)) == 1 + 3  # header and three rows
    assert [row[5] for row in rows_of(r)[1:]] == ["E-0", "E-1", "E-2"]  # the newest rows are kept
    audited = listing(client, world, "?action=audit.exported").json()["items"][0]["data"]
    assert audited["rows"] == 3 and audited["truncated"] is True
    monkeypatch.setattr(service, "MAX_ROWS", 5)
    assert export(client, world, "?action=bug.created").headers["x-truncated"] == "false"  # exactly the cap is not cut


def test_a_bad_filter_is_a_422_and_writes_no_audit_event(client, db, world) -> None:
    assert export(client, world, "?source=nope").status_code == 422
    assert export(client, world, "?actor_id=not-a-uuid").status_code == 422
    assert export(client, world, "?from=yesterday").status_code == 422
    assert listing(client, world, "?action=audit.exported").json()["total"] == 0


def test_export_needs_a_session_and_the_audit_export_key(client, world) -> None:
    assert client.get(f"{O}/{world.a.org.id}/audit-events/export").status_code == 401
    for role in ("qa_lead", "qa_engineer", "developer", "viewer"):
        r = export(client, world, role=role)
        assert r.status_code == 403 and r.json()["error"]["details"]["action"] == "audit.export", role


def test_export_of_another_workspace_is_a_404_and_never_holds_its_rows(client, db, world) -> None:
    put(db, world.b.org, action="bug.created", entity_id="ONLY-IN-B", source="mcp")
    r = client.get(f"{O}/{world.b.org.id}/audit-events/export", headers=world.a.h("org_admin"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "org_not_found"
    mine = export(client, world, "?q=ONLY-IN-B")
    # the header and nothing else: the audit.exported event that records this very search is not in its own file
    assert mine.status_code == 200 and rows_of(mine)[1:] == []
    assert rows_of(export(client, world, "?action=bug.created"))[1:] == []  # B's bug.created event is not in A's file
    assert listing(client, world, "?action=audit.exported", tenant=world.b, role="org_admin").json()["total"] == 0  # B was not exported


def test_the_seed_fixture_adds_events_once_and_only_to_the_named_workspace(client, db, world) -> None:
    from app.seed.audit_events import add_audit_events
    with pytest.raises(ValueError):
        add_audit_events(db, "no-such-workspace", 10)
    assert add_audit_events(db, world.a.org.slug, 120) == 120
    add_audit_events(db, world.a.org.slug, 120)  # again: replaced, not doubled
    assert listing(client, world, "?q=SEED-").json()["total"] == 120
    assert listing(client, world, "?q=SEED-", tenant=world.b).json()["total"] == 0
    assert listing(client, world, "?source=mcp&ai_assisted=true").json()["total"] >= 0


# Volume -----------------------------------------------------------------------------------------------------------

def test_a_filtered_page_and_the_row_count_are_fast_at_50000_events(client, db, world) -> None:
    """REQ-111: p95 under 300 ms on 50,000 events. The measured p95 on the large seed is in the issue review; this guards the order of
    magnitude on a test database (the limit here is twice the target so a slow CI runner does not flake)."""
    now = datetime.now(UTC)
    actors = [world.a.users["org_admin"].id, world.a.users["developer"].id]
    db.execute(insert(AuditEvent), [{
        "id": uuid.uuid4(), "created_at": now - timedelta(seconds=i), "org_id": world.a.org.id, "actor_id": actors[i % 2],
        "action": ("bug.created", "bug.updated", "member.role_changed", "label.created")[i % 4],
        "entity_type": ("bug", "member", "label")[i % 3], "entity_id": f"K-{i}", "data": {"n": i},
        "source": ("ui", "ui", "ui", "api_key", "mcp")[i % 5], "ai_assisted": i % 7 == 0}
        for i in range(50_000)])
    db.flush()
    timings = []
    queries = ("?source=mcp&page_size=25", "?ai_assisted=true&entity_type=bug&page_size=25",
               f"?actor_id={actors[0]}&action=bug&page_size=25", "?page_size=25")
    for q in queries:
        started = time.perf_counter()
        r = listing(client, world, q)
        timings.append(time.perf_counter() - started)
        assert r.status_code == 200 and r.json()["total"] > 0
    assert max(timings) < 0.6, timings
    started = time.perf_counter()
    text = export(client, world, "?source=api_key").text
    assert len(text.splitlines()) == 1 + 10_000 and time.perf_counter() - started < 10
