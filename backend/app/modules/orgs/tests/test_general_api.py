"""API-164 to API-167 and API-170 (I-39): General settings, the logo and Plan and usage (REQ-104, REQ-113).
Each endpoint: happy, invalid, unauthorized, forbidden for every role without the key and a custom role, cross tenant, audit."""

from pathlib import Path

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.modules.audit.infrastructure.models import AuditEvent
from app.modules.orgs.domain import general as rules
from conftest import add_custom_member, auth, make_user

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBPVP8 " + b"\x00" * 32
SVG = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
NON_ADMINS = ["qa_lead", "qa_engineer", "developer", "viewer"]


@pytest.fixture(autouse=True)
def uploads(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    return tmp_path


def url(tenant, tail: str) -> str:  # type: ignore[no-untyped-def]
    return f"/api/v1/orgs/{tenant.org.id}/{tail}"


def logo_post(client, tenant, data: bytes = PNG, name: str = "logo.png", role: str = "org_admin"):  # type: ignore[no-untyped-def]
    return client.post(url(tenant, "settings/general/logo"), files={"file": (name, data, "application/octet-stream")},
                       headers=tenant.h(role))


# API-164 -------------------------------------------------------------------------------------------------------------------

def test_admin_updates_general_and_it_is_audited(client, db, world) -> None:
    body = {"name": "Lumen Freight", "accent_theme": "teal", "time_zone": "Europe/Berlin", "date_format": "iso", "language": "de"}
    r = client.patch(url(world.a, "settings/general"), json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    assert {k: r.json()[k] for k in body} == body and r.json()["logo_url"] is None
    org = client.get(f"/api/v1/orgs/{world.a.org.id}", headers=world.a.h("viewer")).json()
    assert org["accent_theme"] == "teal" and org["time_zone"] == "Europe/Berlin" and org["date_format"] == "iso"
    event = db.scalar(select(AuditEvent).where(AuditEvent.org_id == world.a.org.id, AuditEvent.action == "org.general_updated"))
    assert event is not None and event.data["accent_theme"] == {"from": "indigo", "to": "teal"}


def test_only_the_fields_sent_change(client, world) -> None:
    r = client.patch(url(world.a, "settings/general"), json={"date_format": "mdy"}, headers=world.a.h("org_admin"))
    assert r.status_code == 200 and r.json()["date_format"] == "mdy" and r.json()["time_zone"] == "UTC"


@pytest.mark.parametrize("body", [
    {}, {"name": "X"}, {"name": "x" * 81}, {"accent_theme": "purple"}, {"date_format": "dd/mm"}, {"language": "fr"},
    {"time_zone": "Mars/Base"}, {"time_zone": "../etc/passwd"}, {"time_zone": ""}, {"slug": "new"},
])
def test_general_invalid_is_422(client, world, body) -> None:
    r = client.patch(url(world.a, "settings/general"), json=body, headers=world.a.h("org_admin"))
    assert r.status_code == 422, r.text


@pytest.mark.parametrize("who", NON_ADMINS)
def test_general_is_forbidden_without_the_key(client, world, who: str) -> None:
    r = client.patch(url(world.a, "settings/general"), json={"name": "Nope"}, headers=world.a.h(who))
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


# API-165 to API-167 --------------------------------------------------------------------------------------------------------

@pytest.mark.parametrize(("data", "mime"), [(PNG, "image/png"), (JPEG, "image/jpeg"), (WEBP, "image/webp")])
def test_logo_upload_and_download(client, db, world, data: bytes, mime: str) -> None:
    r = logo_post(client, world.a, data)
    assert r.status_code == 200, r.text
    assert r.json()["logo_url"].startswith(f"/api/v1/orgs/{world.a.org.id}/logo?v=")
    got = client.get(url(world.a, "logo"), headers=world.a.h("viewer"))  # every member can read it
    assert got.status_code == 200 and got.content == data and got.headers["content-type"] == mime
    assert got.headers["x-content-type-options"] == "nosniff"
    assert client.get(f"/api/v1/orgs/{world.a.org.id}", headers=world.a.h("viewer")).json()["logo_url"] == r.json()["logo_url"]
    assert db.scalar(select(AuditEvent).where(AuditEvent.org_id == world.a.org.id, AuditEvent.action == "org.logo_updated"))


def test_a_new_logo_replaces_the_old_file(client, world, uploads: Path) -> None:
    logo_post(client, world.a, PNG)
    logo_post(client, world.a, JPEG, name="b.jpg")
    files = [p for p in (uploads / str(world.a.org.id)).iterdir() if p.name.startswith("logo-")]
    assert len(files) == 1


def test_logo_is_checked_by_content_not_by_name(client, world) -> None:
    assert logo_post(client, world.a, SVG, name="logo.svg").status_code == 415
    assert logo_post(client, world.a, SVG, name="logo.png").status_code == 415  # a lying name
    assert logo_post(client, world.a, b"GIF89a" + b"\x00" * 40, name="logo.png").status_code == 415
    assert logo_post(client, world.a, b"MZ" + b"\x00" * 40, name="logo.png").status_code == 415
    r = logo_post(client, world.a, SVG, name="logo.svg")
    assert r.json()["error"]["code"] == "unsupported_type"
    assert client.get(url(world.a, "logo"), headers=world.a.h("org_admin")).status_code == 404  # nothing was stored


def test_logo_size_limit(client, world) -> None:
    ok = PNG + b"\x00" * (rules.MAX_LOGO_BYTES - len(PNG))
    assert logo_post(client, world.a, ok).status_code == 200
    r = logo_post(client, world.a, ok + b"\x00")  # 512 KB plus one byte
    assert r.status_code == 413 and r.json()["error"]["code"] == "file_too_large"
    assert logo_post(client, world.a, PNG + b"\x00" * (513 * 1024)).status_code == 413


def test_empty_logo_is_422(client, world) -> None:
    assert logo_post(client, world.a, b"").status_code == 422
    r = client.post(url(world.a, "settings/general/logo"), headers=world.a.h("org_admin"))
    assert r.status_code == 422  # no file part


def test_delete_logo(client, db, world, uploads: Path) -> None:
    assert client.delete(url(world.a, "settings/general/logo"), headers=world.a.h("org_admin")).status_code == 204  # none yet: still 204
    logo_post(client, world.a)
    assert client.delete(url(world.a, "settings/general/logo"), headers=world.a.h("org_admin")).status_code == 204
    assert client.get(url(world.a, "logo"), headers=world.a.h("org_admin")).status_code == 404
    assert not [p for p in (uploads / str(world.a.org.id)).iterdir() if p.name.startswith("logo-")]
    removed = db.scalars(select(AuditEvent).where(AuditEvent.org_id == world.a.org.id, AuditEvent.action == "org.logo_updated")).all()
    assert any(e.data.get("removed") for e in removed)


@pytest.mark.parametrize("who", NON_ADMINS)
def test_logo_writes_are_forbidden_without_the_key(client, world, who: str) -> None:
    assert logo_post(client, world.a, role=who).status_code == 403
    assert client.delete(url(world.a, "settings/general/logo"), headers=world.a.h(who)).status_code == 403


def test_logo_get_is_open_to_every_role_and_404_without_a_logo(client, world) -> None:
    for who in ("org_admin", "qa_lead", "qa_engineer", "developer", "viewer"):
        assert client.get(url(world.a, "logo"), headers=world.a.h(who)).status_code == 404


# API-170 -------------------------------------------------------------------------------------------------------------------

def test_plan_and_usage(client, world) -> None:
    r = client.get(url(world.a, "plan"), headers=world.a.h("org_admin"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["plan"] == "solo_flight" and body["plan_display"]["name"] == "Solo Flight"
    assert body["members"] == {"count": 5, "suggested_limit": 3}
    assert body["ai"] == {"today": 0, "last_30_days": 0, "daily_limit": world.a.org.ai_daily_limit}
    assert body["storage_mb"] == 0 and body["invoices"] == "not_available"


@pytest.mark.parametrize("who", NON_ADMINS)
def test_plan_is_forbidden_without_the_key(client, world, who: str) -> None:
    r = client.get(url(world.a, "plan"), headers=world.a.h(who))
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden"


# every endpoint: unauthorized, custom role, cross tenant ---------------------------------------------------------------------

CALLS = [("patch", "settings/general", {"json": {"name": "Nope"}}), ("post", "settings/general/logo", {}),
         ("delete", "settings/general/logo", {}), ("get", "logo", {}), ("get", "plan", {})]


@pytest.mark.parametrize(("method", "path", "kw"), CALLS)
def test_needs_a_token(client, world, method: str, path: str, kw: dict) -> None:  # type: ignore[type-arg]
    r = getattr(client, method)(url(world.a, path), **kw)
    assert r.status_code == 401 and r.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(("method", "path", "kw"), [c for c in CALLS if c[1] != "logo"])
def test_a_custom_role_without_keys_is_forbidden(db, client, world, method: str, path: str, kw: dict) -> None:  # type: ignore[type-arg]
    user = make_user(db)
    add_custom_member(db, world.a.org, user)
    r = getattr(client, method)(url(world.a, path), headers=auth(user), **kw)
    assert r.status_code == 403 and r.json()["error"]["details"]["role"] == "custom"


@pytest.mark.parametrize(("method", "path", "kw"), CALLS)
def test_other_workspaces_are_404(client, world, method: str, path: str, kw: dict) -> None:  # type: ignore[type-arg]
    r = getattr(client, method)(url(world.b, path), headers=world.a.h("org_admin"), **kw)
    assert r.status_code == 404 and r.json()["error"]["code"] == "org_not_found"


def test_one_workspace_logo_never_shows_in_another(client, world) -> None:
    logo_post(client, world.a)
    assert client.get(url(world.b, "logo"), headers=world.b.h("viewer")).status_code == 404


def test_time_zone_rule() -> None:
    assert rules.valid_time_zone("Europe/Berlin") and rules.valid_time_zone("UTC")
    assert not any(rules.valid_time_zone(z) for z in ("", "Nope/Zone", "/etc/passwd", "..", "a" * 65))
