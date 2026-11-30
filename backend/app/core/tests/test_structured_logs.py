"""REQ-212: structured logs carry the request id and org id, name provider, tokens and status for an AI call, and never hold a secret or
user content. The canary test greps the log after a real request."""

import json
import logging
import sys

import pytest

from app.core.canary import assert_no_canary, make_canary
from app.core.logging import EVENT_KINDS, JsonFormatter, log_event, redact
from app.modules.bugs.tests.test_bugs_api import make_project

O = "/api/v1/orgs"


class Capture(logging.Handler):
    def __init__(self) -> None:
        super().__init__()
        self.lines: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.lines.append(JsonFormatter().format(record))  # formatted at emit time, inside the request, like the real handler

    @property
    def text(self) -> str:
        return "\n".join(self.lines)


@pytest.fixture()
def captured():  # type: ignore[no-untyped-def]
    handler = Capture()
    root, old = logging.getLogger(), logging.getLogger().level
    root.addHandler(handler)
    root.setLevel(logging.INFO)
    try:
        yield handler
    finally:
        root.removeHandler(handler)
        root.setLevel(old)


@pytest.mark.parametrize("text", [
    "Authorization: Bearer {c}",
    "authorization=Basic {c}",
    "calling with Bearer {c} now",
    "api_key={c}",
    '{{"password": "{c}"}}',
    "x-api-key: {c}",
    "token={c}&x=1",
])
def test_redact_masks_every_secret_shape(text: str) -> None:
    canary = make_canary("secret")
    out = redact(text.format(c=canary))
    assert canary not in out and "[redacted]" in out


def test_redact_masks_provider_keys_and_jwts() -> None:
    assert "sk-ant-api03-abcdefghijkl" not in redact("key sk-ant-api03-abcdefghijkl used")
    assert "AIzaSyA1234567890abcdefghijk" not in redact("AIzaSyA1234567890abcdefghijk")
    jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghij"
    assert jwt not in redact(f"token was {jwt}")
    assert redact("A normal sentence about a bug") == "A normal sentence about a bug"


def test_an_exception_text_is_redacted_too() -> None:
    canary = make_canary("exc")
    try:
        raise RuntimeError(f"provider said api_key={canary}")
    except RuntimeError:
        record = logging.LogRecord("x", logging.ERROR, "f", 1, "failed", None, exc_info=sys.exc_info())
    assert canary not in JsonFormatter().format(record)


def test_an_event_keeps_only_whitelisted_short_fields() -> None:
    handler = Capture()
    logger = logging.getLogger("test.events")
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    try:
        log_event(logger, "ai_call", feature="bug_writer", provider="mock", input_tokens=12, bug_title="a user title", status="ok",
                  reason="A long free text that a person wrote with punctuation, like this one! <script>")
    finally:
        logger.removeHandler(handler)
    data = json.loads(handler.lines[0])
    assert data["kind"] == "ai_call" and data["feature"] == "bug_writer" and data["input_tokens"] == 12 and data["status"] == "ok"
    assert "bug_title" not in data and "user title" not in handler.text
    assert data["reason"] == "[dropped]"  # not a plain short word
    assert {"request_id", "org_id", "user_id", "ts", "level", "logger"} <= set(data)


def test_an_unknown_event_kind_is_refused() -> None:
    with pytest.raises(ValueError):
        log_event(logging.getLogger("x"), "something_else")
    assert {"ai_call", "integration_call", "webhook_delivery", "mcp_call", "ci_import", "scheduled_job"} == set(EVENT_KINDS)


def test_an_ai_call_is_logged_with_request_id_org_id_and_no_secret_or_content(client, world, captured) -> None:
    canary = make_canary("logs")
    project = make_project(client, world.a)
    notes = f"Checkout fails for the customer, internal note {canary}"
    headers = {**world.a.h("qa_engineer"), "X-Request-Id": "req-test-1234", "X-Api-Key": canary}
    r = client.post(f"{O}/{world.a.org.id}/ai/bug-writer", json={"project_id": project["id"], "notes": notes}, headers=headers)
    assert r.status_code == 200, r.text
    events = [json.loads(line) for line in captured.lines if '"ai_call"' in line]
    assert len(events) == 1
    event = events[0]
    assert (event["feature"], event["provider"], event["status"]) == ("bug_writer", "mock", "ok")
    assert event["input_tokens"] > 0 and event["output_tokens"] > 0 and event["latency_ms"] >= 0
    assert event["org_id"] == str(world.a.org.id) and event["request_id"]
    assert_no_canary(canary, None, captured.text)  # neither the note nor the header value is in any log line
    assert "Checkout fails" not in captured.text  # no user content


def test_a_secret_logged_by_mistake_is_masked_in_the_output(captured) -> None:
    canary = make_canary("mistake")
    logging.getLogger("app.integrations").warning("sending with Authorization: Bearer %s", canary)
    logging.getLogger("app.integrations").warning("config api_key=%s", canary)
    assert_no_canary(canary, None, captured.text)
