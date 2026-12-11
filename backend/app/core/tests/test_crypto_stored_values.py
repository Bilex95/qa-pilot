"""Values already in the database must still decrypt after a `cryptography` upgrade (D-095, REQ-208).

A round trip inside one version cannot show that. These ciphertexts were written by `app.core.crypto.encrypt` on
cryptography 46.0.3 and are fixed here. The keys and the secret are made up for this test. Never regenerate them to
make a failing test pass: a failure means stored AI provider keys would stop opening.
"""

import base64

import pytest

from app.core.config import get_settings
from app.core.crypto import decrypt, key_id_of

PLAIN = "sk-golden-not-a-real-key-pässwörd-日本語"

# A configured SECRETS_ENCRYPTION_KEY (bytes 0 to 31), key id gold1
CONFIGURED = bytes.fromhex(
    "0105676f6c64314673385807e89b105529e2fe2b2214efa04eb18b9492f3fff532c52656cdd34baa0eac6d07b36ea82b270065d7bc08ae785a"
    "08e5f6bc8f6e9b6abe3a6636766b1f10fb053e60a60670"
)
# No key: the development and test key derived from JWT_SECRET with HKDF, key id k1
DERIVED = bytes.fromhex(
    "01026b3124b3aa755cf040f7342e905b34a5ef82af63d09bc703b81ff16235878858ee8a06f96bf6d4876cfa6eb0ce3a0dead04adc64661356"
    "ec97636eb6ba38a3f3bcbb409dc26968fed84870"
)


@pytest.fixture(autouse=True)
def _fresh_settings():
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.mark.parametrize(
    ("blob", "key_id", "env"),
    [
        (
            CONFIGURED,
            "gold1",
            {"SECRETS_ENCRYPTION_KEY": base64.b64encode(bytes(range(32))).decode(), "SECRETS_ENCRYPTION_KEY_ID": "gold1"},
        ),
        (
            DERIVED,
            "k1",
            {
                "SECRETS_ENCRYPTION_KEY": "",
                "SECRETS_ENCRYPTION_KEY_ID": "k1",
                "JWT_SECRET": "golden-jwt-secret-for-tests-only-0123456789",
            },
        ),
    ],
    ids=["configured-key", "derived-key"],
)
def test_a_value_sealed_by_cryptography_46_still_opens(monkeypatch, blob, key_id, env):
    for name, value in {**env, "SECRETS_ENCRYPTION_OLD_KEYS": ""}.items():
        monkeypatch.setenv(name, value)
    get_settings.cache_clear()
    assert key_id_of(blob) == key_id
    assert decrypt(blob) == PLAIN
