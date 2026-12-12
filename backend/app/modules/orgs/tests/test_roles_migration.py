"""Migration 0022 on a database that already has data: every membership and invitation gets the built in role of its v1 `role`, and the
downgrade runs (REQ-099, REQ-214). It uses its own database so the shared test schema is never moved."""

import os
import uuid

from alembic.config import Config
from sqlalchemy import create_engine, make_url, text

from alembic import command
from app.core.config import get_settings
from app.core.permissions import builtin_keys

ROLES = ("org_admin", "qa_lead", "qa_engineer", "developer", "viewer")


def test_upgrade_backfills_every_membership_and_downgrade_runs() -> None:
    base = make_url(get_settings().database_url)
    name = f"{base.database}_migration_test"
    admin = create_engine(base, isolation_level="AUTOCOMMIT")
    url = base.set(database=name).render_as_string(hide_password=False)
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{name}"'))
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    try:
        cfg = Config(os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", "alembic.ini"))
        cfg.attributes["url"] = url
        cfg.attributes["configure_logger"] = False
        command.upgrade(cfg, "0021")
        engine = create_engine(url)
        orgs = [uuid.uuid4(), uuid.uuid4()]
        with engine.begin() as conn:
            for n, org in enumerate(orgs):
                conn.execute(text("INSERT INTO organizations (id, name, slug, ai_enabled, ai_daily_limit, created_at, updated_at) "
                                  "VALUES (:id, 'Org', :slug, true, 500, now(), now())"), {"id": org, "slug": f"org-{n}"})
                for role in ROLES:
                    user = uuid.uuid4()
                    conn.execute(text("INSERT INTO users (id, email, full_name, password_hash, is_active, created_at, updated_at) "
                                      "VALUES (:id, :email, 'U', 'x', true, now(), now())"),
                                 {"id": user, "email": f"{user.hex}@example.test"})
                    conn.execute(text("INSERT INTO memberships (id, org_id, user_id, role, status, created_at, updated_at) "
                                      "VALUES (:id, :org, :user, :role, 'active', now(), now())"),
                                 {"id": uuid.uuid4(), "org": org, "user": user, "role": role})
                    conn.execute(text("INSERT INTO invitations (id, org_id, email, role, token_hash, expires_at, created_at, "
                                      "updated_at) VALUES (:id, :org, 'i@example.test', :role, :hash, now(), now(), now())"),
                                 {"id": uuid.uuid4(), "org": org, "role": role, "hash": uuid.uuid4().hex})

        command.upgrade(cfg, "head")
        with engine.connect() as conn:
            assert conn.scalar(text("SELECT count(*) FROM roles WHERE is_builtin")) == 10
            for table in ("memberships", "invitations"):
                matched = conn.scalar(text(f"SELECT count(*) FROM {table} t JOIN roles r ON r.id = t.role_id "  # noqa: S608
                                           "WHERE r.org_id = t.org_id AND r.key = t.role"))
                assert matched == 10, table
            per_role = conn.execute(text("SELECT r.key, count(*) FROM role_permissions p JOIN roles r ON r.id = p.role_id "
                                         "WHERE r.org_id = :org GROUP BY r.key"), {"org": orgs[0]}).all()
            assert {key for key, _ in per_role} == set(ROLES)
            for role in ROLES:  # the keys after 0024 are the catalogue's, so existing workspaces behave like new ones (D-160)
                got = {k for (k,) in conn.execute(text("SELECT p.permission_key FROM role_permissions p JOIN roles r ON r.id = p.role_id "
                                                       "WHERE r.org_id = :org AND r.key = :key"), {"org": orgs[0], "key": role})}
                assert got == builtin_keys(role), role

        command.downgrade(cfg, "0021")
        with engine.connect() as conn:
            assert conn.scalar(text("SELECT to_regclass('roles')")) is None
            assert conn.scalar(text("SELECT count(*) FROM memberships")) == 10
        command.upgrade(cfg, "head")
        engine.dispose()
    finally:
        with admin.connect() as conn:
            conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        admin.dispose()
