"""CSV rules of the audit export (REQ-112): which columns, formula neutralising, and what never leaves the server."""

import csv
import io
import json
from collections.abc import Sequence
from typing import Any

MAX_ROWS = 50_000
COLUMNS = ("time", "actor", "actor_id", "action", "entity_type", "entity_id", "source", "ai_assisted", "api_key_prefix", "tool_name",
           "request_id", "details")

_FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")
_SECRET_WORDS = ("password", "token", "secret", "api_key", "authorization")


def safe_cell(value: object) -> str:
    """A cell a spreadsheet would read as a formula (starts with =, +, -, @, a tab or a carriage return) gets a leading quote, so it
    is shown as text (OWASP CSV injection). Applied to every cell, also names a person typed themselves."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in _FORMULA_STARTS else text


def scrub(value: Any) -> Any:
    """The event data without any key that looks like a secret, at every depth (the log never stores one; the export checks again)."""
    if isinstance(value, dict):
        return {k: scrub(v) for k, v in value.items() if not any(w in str(k).lower() for w in _SECRET_WORDS)}
    if isinstance(value, list):
        return [scrub(v) for v in value]
    return value


def line(cells: Sequence[object]) -> str:
    buf = io.StringIO()
    csv.writer(buf, lineterminator="\r\n").writerow([safe_cell(c) for c in cells])
    return buf.getvalue()


def details(data: dict[str, Any] | None) -> str:
    return json.dumps(scrub(data or {}), sort_keys=True, ensure_ascii=False, separators=(",", ":"))
