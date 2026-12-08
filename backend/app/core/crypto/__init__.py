"""One way to encrypt stored secrets (D-095, REQ-208).

AES 256 GCM through the `cryptography` package. The key comes from the environment (`SECRETS_ENCRYPTION_KEY`, base64 of 32
random bytes) and has an id (`SECRETS_ENCRYPTION_KEY_ID`, default `k1`). Older keys stay readable through
`SECRETS_ENCRYPTION_OLD_KEYS` (`id:base64,id:base64`) so the secret can rotate: new values use the current key, old values
still decrypt, and `reencrypt` moves a value to the current key.

Stored layout (one bytes value): version byte 0x01, key id length (1 byte), key id (ASCII), 12 byte nonce, ciphertext with
the 16 byte GCM tag. The key id is also the associated data, so a value cannot be relabelled to another key.

Only ciphertext goes to the database and backups. Never log, audit, export or return a decrypted value.
"""

import base64
import binascii
import hashlib
import os
import re
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

from app.core.config import Settings, get_settings

VERSION = 1
NONCE_BYTES = 12
KEY_BYTES = 32
_KEY_ID = re.compile(r"^[A-Za-z0-9_.-]{1,32}$")


class CryptoError(Exception):
    """Raised for a bad key, a bad value or a failed integrity check. The message never contains secret material."""


@dataclass(frozen=True)
class KeyRing:
    current_id: str
    keys: dict[str, bytes]


def parse_key(value: str) -> bytes:
    """Decode a base64 key and check that it is exactly 32 bytes."""
    try:
        raw = base64.b64decode(value.strip(), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise CryptoError("The encryption key is not valid base64") from exc
    if len(raw) != KEY_BYTES:
        raise CryptoError("The encryption key must decode to exactly 32 bytes")
    return raw


def generate_key() -> str:
    """A new key for `.env`: python -c "from app.core.crypto import generate_key;print(generate_key())"."""
    return base64.b64encode(os.urandom(KEY_BYTES)).decode("ascii")


def _check_id(key_id: str) -> str:
    if not _KEY_ID.match(key_id):
        raise CryptoError("The encryption key id must be 1 to 32 letters, digits, dot, dash or underscore")
    return key_id


def validate_settings(settings: Settings) -> None:
    """Called at start up. Production needs a valid key; other environments may leave it empty (see build_keyring)."""
    if settings.secrets_encryption_key:
        build_keyring(settings)
    elif settings.is_production:
        raise RuntimeError(
            "SECRETS_ENCRYPTION_KEY is not set. Generate one with: "
            'python -c "import base64,os;print(base64.b64encode(os.urandom(32)).decode())"'
        )


def build_keyring(settings: Settings) -> KeyRing:
    current_id = _check_id(settings.secrets_encryption_key_id)
    keys: dict[str, bytes] = {}
    for item in filter(None, (p.strip() for p in settings.secrets_encryption_old_keys.split(","))):
        key_id, sep, value = item.partition(":")
        if not sep:
            raise CryptoError("SECRETS_ENCRYPTION_OLD_KEYS entries must look like id:base64key")
        keys[_check_id(key_id.strip())] = parse_key(value)
    if settings.secrets_encryption_key:
        keys[current_id] = parse_key(settings.secrets_encryption_key)
    elif settings.is_production:
        raise CryptoError("SECRETS_ENCRYPTION_KEY is not set")
    else:
        # Development and test only: derive a stable key from JWT_SECRET so data written by one process reads in the next.
        # Production never gets here (it refuses to start without a key).
        derived = HKDF(algorithm=SHA256(), length=KEY_BYTES, salt=None, info=b"qa-pilot secrets v1").derive(
            hashlib.sha256(settings.jwt_secret.encode()).digest()
        )
        keys[current_id] = derived
    return KeyRing(current_id=current_id, keys=keys)


def _ring() -> KeyRing:
    return build_keyring(get_settings())


def encrypt(plaintext: str) -> bytes:
    ring = _ring()
    key_id = ring.current_id.encode("ascii")
    nonce = os.urandom(NONCE_BYTES)
    sealed = AESGCM(ring.keys[ring.current_id]).encrypt(nonce, plaintext.encode("utf-8"), key_id)
    return bytes([VERSION, len(key_id)]) + key_id + nonce + sealed


def key_id_of(blob: bytes) -> str:
    """The id of the key that sealed this value (not secret)."""
    if len(blob) < 2 + 1 + NONCE_BYTES + 16 or blob[0] != VERSION:
        raise CryptoError("Not a valid encrypted value")
    length = blob[1]
    if length == 0 or len(blob) < 2 + length + NONCE_BYTES + 16:
        raise CryptoError("Not a valid encrypted value")
    try:
        return blob[2 : 2 + length].decode("ascii")
    except UnicodeDecodeError as exc:
        raise CryptoError("Not a valid encrypted value") from exc


def decrypt(blob: bytes) -> str:
    key_id = key_id_of(blob)
    ring = _ring()
    key = ring.keys.get(key_id)
    if key is None:
        raise CryptoError("The key that sealed this value is not configured")
    start = 2 + len(key_id)
    nonce = blob[start : start + NONCE_BYTES]
    try:
        return AESGCM(key).decrypt(nonce, blob[start + NONCE_BYTES :], key_id.encode("ascii")).decode("utf-8")
    except (InvalidTag, UnicodeDecodeError) as exc:
        raise CryptoError("The value failed its integrity check (wrong key or changed data)") from exc


def needs_rotation(blob: bytes) -> bool:
    return key_id_of(blob) != _ring().current_id


def reencrypt(blob: bytes) -> bytes:
    """Move a value to the current key (a no op copy when it already uses it)."""
    return blob if not needs_rotation(blob) else encrypt(decrypt(blob))
