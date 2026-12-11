"""What a read tool is (REQ-078). A tool is one function that calls the application service of the module that owns the data (never its
repository), under the caller's organization and role, and returns plain data the model may read. A tool never writes."""

import json
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.permissions import RoleKey, allows

FIELD_CHARS = 300  # text of a record is cut to this before the model sees it
RESULT_CHARS = 7000  # one tool result is at most this long; whole items are dropped from the end, so the JSON stays valid


@dataclass(frozen=True)
class Record:
    """A record a tool returned: what the answer may link to."""

    type: str  # bug, run, release, case, project
    id: uuid.UUID
    key: str
    label: str


@dataclass(frozen=True)
class ToolContext:
    db: Session
    org_id: uuid.UUID
    user_id: uuid.UUID
    role: RoleKey
    permissions: frozenset[str] | None = None  # the keys read from the database for this request

    def can(self, action: str) -> bool:
        return allows(self.permissions, self.role, action)


@dataclass
class ToolOutput:
    data: dict[str, Any]
    records: list[Record] = field(default_factory=list)


class ToolNotFound(Exception):
    """The record does not exist for this person: another workspace's id, a deleted record and an unknown key all look the same (D-003)."""


@dataclass(frozen=True)
class Tool:
    name: str
    description: str  # for the model: what it returns and what arguments it takes (static text, never user content)
    permission: str  # the key the caller's role must hold, the same key the matching screen and endpoint need
    args: type[BaseModel]
    run: Callable[[ToolContext, Any], ToolOutput]


def cut(text: str | None, limit: int = FIELD_CHARS) -> str:
    text = (text or "").strip()
    return text if len(text) <= limit else text[:limit] + "..."


def serialise(data: dict[str, Any]) -> str:
    """One line of JSON (a newline inside user text is escaped, so a record can never start a new line of the tool results block). Whole
    items leave from the end of the largest list until the result fits."""
    data = dict(data)
    text = json.dumps(data, default=str, ensure_ascii=False, separators=(",", ":"))
    while len(text) > RESULT_CHARS:
        lists = [k for k, v in data.items() if isinstance(v, list) and v]
        if not lists:
            return json.dumps({"error": "result too large"})
        biggest = max(lists, key=lambda k: len(data[k]))
        data[biggest] = data[biggest][:-1]
        data["truncated"] = True
        text = json.dumps(data, default=str, ensure_ascii=False, separators=(",", ":"))
    return text
