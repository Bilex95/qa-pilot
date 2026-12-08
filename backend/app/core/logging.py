"""Structured JSON logs with request context (REQ-212). One formatter for every log line: timestamp, level, logger, message, request id,
user id and org id. Never log secrets or user content: secrets are masked by `redact` (an Authorization header, a bearer token, an API
key, a password, a JWT), and event fields go through a whitelist (`log_event`), so a bug title, a comment or a prompt cannot reach a log
by accident."""

import json
import logging
import re
import sys
from datetime import UTC, datetime
from typing import Any

from app.core.request_context import current as request_info

REDACTED = "[redacted]"
_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"(?i)(authorization[\"']?\s*[:=]\s*[\"']?)(?:bearer\s+|basic\s+)?[^\s\"',;]+"), rf"\1{REDACTED}"),
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}"), rf"\1 {REDACTED}"),
    (re.compile(r"(?i)((?:api[_-]?key|x-api-key|secret|password|passwd|token|private[_-]?key)[\"']?\s*[:=]\s*[\"']?)[^\s\"',;&]+"),
     rf"\1{REDACTED}"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{10,}"), REDACTED),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{20,}"), REDACTED),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}"), REDACTED),
)

# The events of REQ-212: the `kind` of a structured event line.
EVENT_KINDS = frozenset({"ai_call", "integration_call", "webhook_delivery", "mcp_call", "ci_import", "scheduled_job"})
# The only fields an event may carry. Counts, names of providers and features, outcomes and timings: never text a person wrote.
EVENT_FIELDS = frozenset({"feature", "provider", "model", "status", "outcome", "attempts", "input_tokens", "output_tokens", "latency_ms",
                          "http_status", "items", "job", "integration", "tool", "event", "reason"})
_SAFE_WORD = re.compile(r"[A-Za-z0-9_.:/ -]{0,64}")
_LINE_KEYS = ("method", "path", "status", "latency_ms", "kind", *sorted(EVENT_FIELDS - {"status", "latency_ms"}))


def redact(text: str) -> str:
    """Mask every secret shaped value in `text`."""
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def _safe_value(value: Any) -> Any:
    """Numbers, booleans and short plain words only; anything else is dropped so user content cannot ride along."""
    if value is None or isinstance(value, bool | int | float):
        return value
    if isinstance(value, str) and _SAFE_WORD.fullmatch(value):
        return redact(value)
    return "[dropped]"


def log_event(logger: logging.Logger, kind: str, **fields: Any) -> None:
    """One structured event line (REQ-212) with the request id and org id the formatter adds. Unknown fields are not logged."""
    if kind not in EVENT_KINDS:
        raise ValueError(f"unknown log event kind {kind!r}")
    extra = {k: v for k, v in fields.items() if k in EVENT_FIELDS}
    logger.info(kind, extra={"kind": kind, **{f"ev_{k}": _safe_value(v) for k, v in extra.items()}})


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        info = request_info()
        data: dict[str, Any] = {
            "ts": datetime.now(UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "msg": redact(record.getMessage()),
            "request_id": info.request_id,
            "user_id": info.user_id,
            "org_id": info.org_id,
        }
        for key in _LINE_KEYS:
            if hasattr(record, key):
                data[key] = getattr(record, key)
            elif hasattr(record, f"ev_{key}"):
                data[key] = getattr(record, f"ev_{key}")
        if record.exc_info:
            data["exc"] = redact(self.formatException(record.exc_info))
        return json.dumps(data)


def configure_logging(level: str) -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level.upper())
    for noisy in ("uvicorn.access",):
        logging.getLogger(noisy).handlers = []
        logging.getLogger(noisy).propagate = False
