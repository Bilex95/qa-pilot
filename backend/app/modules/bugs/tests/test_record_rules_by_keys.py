"""D-160 (BL-091): every record level rule is decided by permission keys. A custom role holding exactly the keys of a built in role gets
the same answer as that role on every rule (own bugs only, self assignment, the moves of the workflow, delete any comment or file), and
a role with only some of the keys gets only those behaviours."""

import random
import string
import uuid
from pathlib import Path

import pytest
from sqlalchemy import update

from app.core.config import get_settings
from app.core.permissions import Role, builtin_keys
from app.modules.bugs.domain.rules import STATUSES
from app.modules.bugs.infrastructure.models import Bug
from app.modules.bugs.tests.test_attachments_api import attach
from app.modules.bugs.tests.test_bugs_api import make_bug, make_project
from app.modules.bugs.tests.test_comments_api import say
from conftest import add_custom_member, add_member, auth, make_user

O = "/api/v1/orgs"


@pytest.fixture(autouse=True)
def uploads(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    return tmp_path


class _As:
    """Just enough of a tenant for the helpers of the other test files: every role name means this one person."""

    def __init__(self, org, headers):  # type: ignore[no-untyped-def]
        self.org, self._headers = org, headers

    def h(self, _role: str) -> dict[str, str]:
        return self._headers


def _custom(db, world, keys):  # type: ignore[no-untyped-def]
    user = make_user(db)
    add_custom_member(db, world.a.org, user, keys)
    db.commit()
    return user


def _probe(client, db, world, headers, me):  # type: ignore[no-untyped-def]
    """What this person gets on every record rule, as plain status codes and lists."""
    other = make_user(db)  # a QA Engineer who is nobody under test: reporter, assignee, comment author and uploader
    add_member(db, world.a.org, other, Role.QA_ENGINEER)
    db.commit()
    tenant = _As(world.a.org, auth(other))
    letters = "".join(random.choices(string.ascii_uppercase, k=6))  # noqa: S311 test data, not a secret
    project = make_project(client, world.a, key=letters)
    out: dict[str, object] = {}
    base = f"{O}/{tenant.org.id}"

    # edit a bug someone else reported, and one this person reported
    theirs = make_bug(client, tenant, project, title="Reported by someone else")
    out["edit_other"] = client.patch(f"{base}/bugs/{theirs['id']}", json={"title": "Changed by the probe"}, headers=headers).status_code
    mine = client.post(f"{base}/bugs", json={"project_id": project["id"], "title": "Reported by the probe"}, headers=headers)
    out["create"] = mine.status_code
    if mine.status_code == 201:
        out["edit_own"] = client.patch(f"{base}/bugs/{mine.json()['id']}", json={"title": "Own change"}, headers=headers).status_code

    # assignment: create with someone else, take a free bug, give a free bug away, take a taken bug
    out["create_assigned_other"] = client.post(f"{base}/bugs", json={"project_id": project["id"], "title": "Assigned at creation",
                                                                     "assignee_id": str(other.id)}, headers=headers).status_code
    free, taken = make_bug(client, tenant, project, title="Free bug"), make_bug(client, tenant, project, title="Taken bug",
                                                                                 assignee_id=str(other.id))
    out["assign_self_free"] = client.patch(f"{base}/bugs/{free['id']}", json={"assignee_id": str(me.id)}, headers=headers).status_code
    out["assign_self_taken"] = client.patch(f"{base}/bugs/{taken['id']}", json={"assignee_id": str(me.id)}, headers=headers).status_code
    out["assign_other"] = client.patch(f"{base}/bugs/{free['id']}", json={"assignee_id": str(other.id)}, headers=headers).status_code

    # the moves: every status, bug assigned to me, to someone else, to nobody
    for status in STATUSES:
        for label, assignee in (("me", me.id), ("other", other.id), ("nobody", None)):
            bug = make_bug(client, tenant, project, title=f"Bug in {status}")
            db.execute(update(Bug).where(Bug.id == uuid.UUID(bug["id"])).values(status=status, assignee_id=assignee))
            db.commit()
            r = client.get(f"{base}/bugs/{bug['id']}/transitions", headers=headers)
            out[f"moves {status} {label}"] = r.json()["allowed"] if r.status_code == 200 else r.status_code
    # a move that assigns: start work on an unassigned triaged bug
    start = make_bug(client, tenant, project, title="Start work here")
    db.execute(update(Bug).where(Bug.id == uuid.UUID(start["id"])).values(status="triaged"))
    db.commit()
    moved = client.post(f"{base}/bugs/{start['id']}/transitions", json={"to_status": "in_progress"}, headers=headers)
    out["start_work"] = (moved.status_code, moved.json().get("assignee_id") == str(me.id) if moved.status_code == 200 else None)

    # delete anyone's comment and file
    note = say(client, tenant, theirs, "A comment by someone else")
    out["delete_other_comment"] = client.delete(f"{base}/comments/{note['id']}", headers=headers).status_code
    file = attach(client, tenant, theirs).json()
    out["delete_other_file"] = client.delete(f"{base}/attachments/{file['id']}", headers=headers).status_code
    return out


@pytest.mark.parametrize("role", list(Role))
def test_a_custom_role_with_the_keys_of_a_built_in_role_behaves_like_it(client, db, world, role) -> None:
    built_in = _probe(client, db, world, world.a.h(role), world.a.users[role])
    user = _custom(db, world, builtin_keys(role))
    custom = _probe(client, db, world, auth(user), user)
    assert custom == built_in


def test_the_developer_limits_come_from_missing_keys_not_from_the_name(client, db, world) -> None:
    """A custom role with the Developer keys plus `bug.update_any` edits others' bugs and still cannot take a bug that is taken."""
    keys = set(builtin_keys(Role.DEVELOPER)) | {"bug.update_any"}
    user = _custom(db, world, keys)
    got = _probe(client, db, world, auth(user), user)
    assert got["edit_other"] == 200 and got["assign_self_taken"] == 403 and got["delete_other_comment"] == 403


def test_a_role_with_assign_any_assigns_to_anyone_and_one_with_delete_any_deletes(client, db, world) -> None:
    keys = set(builtin_keys(Role.DEVELOPER)) | {"bug.assign_any", "comment.delete_any", "attachment.delete_any", "bug.transition_any"}
    user = _custom(db, world, keys)
    got = _probe(client, db, world, auth(user), user)
    assert got["create_assigned_other"] == 201 and got["assign_other"] == 200 and got["assign_self_taken"] == 200
    assert got["delete_other_comment"] == 204 and got["delete_other_file"] == 204
    assert got["moves triaged other"] == ["in_progress"] and got["start_work"] == (200, False)  # moving does not take the bug


def test_a_role_with_only_the_qa_moves_sees_only_the_qa_moves(client, db, world) -> None:
    user = _custom(db, world, {"bug.read", "bug.transition", "bug.transition_qa", "bug.transition_any"})
    got = _probe(client, db, world, auth(user), user)
    assert got["moves verified other"] == ["closed", "reopened"]
    assert got["moves triaged other"] == [] and got["moves new other"] == ["triaged"]  # no fixing moves, no lead moves
    assert got["create"] == 403  # no bug.create
