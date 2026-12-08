"""REFRESH_GRACE_SECONDS (D-142) is checked at startup: a value outside 5 to 30 or not a number stops the app from reading its settings."""
import pytest
from pydantic import ValidationError

from app.core.config import Settings, get_settings


@pytest.mark.parametrize("value", ["4", "31", "0", "-1", "abc", "", "20.5"])
def test_a_grace_window_outside_5_to_30_or_not_a_number_is_rejected(monkeypatch, value) -> None:
    monkeypatch.setenv("REFRESH_GRACE_SECONDS", value)
    with pytest.raises(ValidationError):
        Settings()


@pytest.mark.parametrize("value", [5, 20, 30])
def test_a_grace_window_from_5_to_30_is_accepted(monkeypatch, value) -> None:
    monkeypatch.setenv("REFRESH_GRACE_SECONDS", str(value))
    assert Settings().refresh_grace_seconds == value


def test_the_default_is_20_and_get_settings_refuses_a_bad_value(monkeypatch) -> None:
    monkeypatch.delenv("REFRESH_GRACE_SECONDS", raising=False)
    assert Settings().refresh_grace_seconds == 20
    monkeypatch.setenv("REFRESH_GRACE_SECONDS", "31")
    get_settings.cache_clear()
    try:
        with pytest.raises(ValidationError):
            get_settings()
    finally:
        monkeypatch.delenv("REFRESH_GRACE_SECONDS", raising=False)
        get_settings.cache_clear()
