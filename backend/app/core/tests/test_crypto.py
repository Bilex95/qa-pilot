"""Secret encryption (D-095, REQ-208): round trip, wrong key, rotation, tamper, production refusal, canary helper."""

import base64
import logging

import pytest

from app.core.canary import assert_no_canary, make_canary
from app.core.config import get_settings
from app.core.crypto import (
    CryptoError,
    decrypt,
    encrypt,
    generate_key,
    key_id_of,
    needs_rotation,
    reencrypt,
)


@pytest.fixture(autouse=True)
def _fresh_settings():
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _use(monkeypatch, key: str, key_id: str = "k1", old: str = "") -> None:
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", key)
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY_ID", key_id)
    monkeypatch.setenv("SECRETS_ENCRYPTION_OLD_KEYS", old)
    get_settings.cache_clear()


def test_round_trip_and_ciphertext_is_not_plain(monkeypatch):
    _use(monkeypatch, generate_key())
    secret = make_canary("roundtrip")
    blob = encrypt(secret)
    assert isinstance(blob, bytes) and secret.encode() not in blob
    assert decrypt(blob) == secret
    assert encrypt(secret) != blob  # a fresh nonce every time


def test_unicode_and_empty_values(monkeypatch):
    _use(monkeypatch, generate_key())
    for value in ("", "pässwörd-日本語-🔑"):
        assert decrypt(encrypt(value)) == value


def test_wrong_key_fails(monkeypatch):
    _use(monkeypatch, generate_key())
    blob = encrypt("value")
    _use(monkeypatch, generate_key())
    with pytest.raises(CryptoError, match="integrity"):
        decrypt(blob)


def test_tampered_ciphertext_is_rejected(monkeypatch):
    _use(monkeypatch, generate_key())
    blob = bytearray(encrypt("value"))
    blob[-1] ^= 0x01
    with pytest.raises(CryptoError):
        decrypt(bytes(blob))


def test_relabelling_the_key_id_is_rejected(monkeypatch):
    key = generate_key()
    _use(monkeypatch, key, "k1", f"k2:{key}")
    blob = bytearray(encrypt("value"))
    blob[3] = ord("2")  # k1 -> k2, same key material, but the id is the associated data
    with pytest.raises(CryptoError):
        decrypt(bytes(blob))


@pytest.mark.parametrize("blob", [b"", b"\x01", b"\x02" + b"\x00" * 40, b"\x01\x00" + b"\x00" * 40, b"short"])
def test_garbage_is_rejected(monkeypatch, blob):
    _use(monkeypatch, generate_key())
    with pytest.raises(CryptoError):
        decrypt(blob)


def test_key_id_rotation_keeps_old_values_readable(monkeypatch):
    old_key, new_key = generate_key(), generate_key()
    _use(monkeypatch, old_key, "k1")
    old_blob = encrypt("before rotation")
    assert key_id_of(old_blob) == "k1"

    _use(monkeypatch, new_key, "k2", f"k1:{old_key}")
    assert decrypt(old_blob) == "before rotation"
    assert needs_rotation(old_blob)
    new_blob = reencrypt(old_blob)
    assert key_id_of(new_blob) == "k2" and not needs_rotation(new_blob)
    assert reencrypt(new_blob) == new_blob

    _use(monkeypatch, new_key, "k2")  # old key removed: only re encrypted values still read
    assert decrypt(new_blob) == "before rotation"
    with pytest.raises(CryptoError, match="not configured"):
        decrypt(old_blob)


@pytest.mark.parametrize(
    "key",
    ["not base64 !!", base64.b64encode(b"too short").decode(), base64.b64encode(b"x" * 33).decode()],
)
def test_invalid_key_is_refused(monkeypatch, key):
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", key)
    get_settings.cache_clear()
    with pytest.raises(CryptoError):
        get_settings()


def test_invalid_key_id_and_old_keys_are_refused(monkeypatch):
    _use(monkeypatch, generate_key(), "bad id!")
    with pytest.raises(CryptoError, match="key id"):
        get_settings()
    _use(monkeypatch, generate_key(), "k1", "missing-colon")
    with pytest.raises(CryptoError, match="id:base64key"):
        get_settings()


def test_production_refuses_to_start_without_the_key(monkeypatch):
    monkeypatch.delenv("QAP_TEST_MODE", raising=False)  # the conftest sets it for every test; production must not have it (D-133)
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://app:not-the-default@db:5432/app")
    monkeypatch.setenv("SECRETS_ENCRYPTION_KEY", "")
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="SECRETS_ENCRYPTION_KEY is not set"):
        get_settings()


def test_test_environment_works_without_a_key(monkeypatch):
    _use(monkeypatch, "")
    assert decrypt(encrypt("value")) == "value"
    assert decrypt(encrypt("value")) == "value"  # the derived key is stable inside the process


def test_settings_repr_hides_the_keys(monkeypatch):
    key = generate_key()
    _use(monkeypatch, key, "k1", f"k0:{key}")
    assert key not in repr(get_settings())


def test_canary_helper_passes_clean_output_and_catches_leaks(caplog):
    canary = make_canary("probe")
    assert_no_canary(canary, response={"ok": True}, logs="nothing here", audit=[{"action": "x"}])
    for leak in (
        {"response": {"key": canary}},
        {"logs": f"saved {canary}"},
        {"audit": [{"detail": canary}]},
        {"response": base64.b64encode(canary.encode()).decode()},
        {"logs": canary.encode().hex()},
    ):
        with pytest.raises(AssertionError, match="canary leaked"):
            assert_no_canary(canary, **leak)


def test_encrypting_does_not_log_the_secret(caplog):
    canary = make_canary("logs")
    with caplog.at_level(logging.DEBUG):
        decrypt(encrypt(canary))
    assert_no_canary(canary, logs=caplog.text)
