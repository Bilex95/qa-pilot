"""Canary helper for tests (REQ-208): prove a secret never leaves the server.

A test stores a recognisable fake secret (the canary), runs the feature, then calls `assert_no_canary` on everything that
could leak it: the HTTP response, the captured log text and the audit rows. Later issues reuse it for provider keys, TOTP
secrets, integration tokens and the SMTP password. The helper also looks for the base64 and hex forms of the canary.
"""

import base64
import json
from collections.abc import Iterable
from typing import Any

CANARY_PREFIX = "canary-secret-"


def make_canary(label: str = "") -> str:
    """A fake secret that is easy to search for and never a real credential."""
    return f"{CANARY_PREFIX}{label or 'value'}-7f3a9c1e"


def _forms(canary: str) -> list[str]:
    raw = canary.encode()
    return [canary, base64.b64encode(raw).decode(), base64.urlsafe_b64encode(raw).decode().rstrip("="), raw.hex()]


def _text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    if hasattr(value, "text") and hasattr(value, "status_code"):  # an HTTP response, headers included
        headers = " ".join(f"{k}: {v}" for k, v in getattr(value, "headers", {}).items())
        return f"{headers} {value.text}"
    if isinstance(value, dict):
        return json.dumps(value, default=str)
    if isinstance(value, Iterable):
        return "\n".join(_text(v) for v in value)
    return str(value)


def assert_no_canary(canary: str, response: Any = None, logs: Any = None, audit: Any = None, *extra: Any) -> None:
    """Fail when the canary (or its base64 or hex form) appears in the response, the logs, the audit rows or `extra`.

    `response` may be a response object, a dict or text; `logs` the captured log text (`caplog.text`); `audit` an iterable of
    audit rows or dicts (their `str` or JSON is searched).
    """
    parts = [("response", response), ("logs", logs), ("audit", audit)]
    parts += [(f"extra[{i}]", e) for i, e in enumerate(extra)]
    for name, part in parts:
        haystack = _text(part)
        for form in _forms(canary):
            if form in haystack:
                raise AssertionError(f"secret canary leaked into {name}")
