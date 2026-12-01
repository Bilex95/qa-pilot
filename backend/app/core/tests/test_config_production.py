"""Production refuses the development database default (public repo hardening)."""

import pytest

from app.core.config import DEV_DATABASE_URL, get_settings
from app.core.crypto import generate_key


@pytest.fixture(autouse=True)
def _fresh_settings(monkeypatch):
    monkeypatch.delenv("QAP_TEST_MODE", raising=False)  # the suite turns it on for every test (conftest); production must not have it
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_production_refuses_to_start_in_test_mode(monkeypatch):
    """QAP_TEST_MODE swaps the AI providers for stand ins (D-086, D-133): with APP_ENV=production the app must not start."""
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", generate_key())
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://app:not-the-default@db:5432/app")
    monkeypatch.setenv("QAP_TEST_MODE", "1")
    with pytest.raises(RuntimeError, match="QAP_TEST_MODE is set while APP_ENV=production"):
        get_settings()
    monkeypatch.delenv("QAP_TEST_MODE")
    get_settings.cache_clear()
    assert get_settings().is_production  # the same settings start once the flag is gone


def test_the_stand_in_is_on_in_test_mode_and_never_in_production(monkeypatch):
    from app.core.config import Settings
    from app.modules.ai.infrastructure import factory

    monkeypatch.setenv("QAP_TEST_MODE", "1")
    assert factory.stub_enabled(Settings()) is True
    monkeypatch.setenv("APP_ENV", "production")
    assert factory.stub_enabled(Settings()) is False  # even with the flag, the stand in is never used in production


def test_production_refuses_the_development_database_url(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DATABASE_URL", DEV_DATABASE_URL)
    with pytest.raises(RuntimeError, match="development default"):
        get_settings()


def test_docs_and_schema_are_off_in_production_and_on_in_development(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import create_app

    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://app:not-the-default@db:5432/app")
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", generate_key())
    get_settings.cache_clear()
    prod = TestClient(create_app())
    assert prod.get("/api/v1/docs").status_code == 404
    assert prod.get("/api/v1/openapi.json").status_code == 404

    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()
    dev = TestClient(create_app())
    assert dev.get("/api/v1/docs").status_code == 200
    assert dev.get("/api/v1/openapi.json").status_code == 200


def test_production_accepts_its_own_database_url(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", generate_key())
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://app:not-the-default@db:5432/app")
    assert get_settings().database_url.startswith("postgresql+psycopg://app:")
