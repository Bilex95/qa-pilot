"""The workspace logo on the upload volume (D-009): a random name in the folder of the workspace, never a public path. The only way
out is the authenticated logo endpoint (API-167)."""

import contextlib
import os
import uuid
from pathlib import Path

from app.core.config import get_settings


def path_for(org_id: uuid.UUID, key: str) -> Path:
    return Path(get_settings().upload_dir) / str(org_id) / key


def save(org_id: uuid.UUID, data: bytes) -> str:
    key = f"logo-{uuid.uuid4().hex}"
    target = path_for(org_id, key)
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(key + ".part")
    partial.write_bytes(data)
    os.replace(partial, target)
    return key


def remove(org_id: uuid.UUID, key: str) -> None:
    with contextlib.suppress(FileNotFoundError):
        path_for(org_id, key).unlink()
