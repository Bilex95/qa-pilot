"""The tool registry of Ask QA Pilot: which tools a role may use, and the one place a tool is run (REQ-078).

`available(role)` is what the model is told about, so a tool the role may not use is never offered; `dispatch` checks the same permission
again, because the model could name any tool. Both use the permission table of the application, the same one the endpoints use."""

from dataclasses import dataclass

from pydantic import ValidationError

from app.core.permissions import Role, can
from app.modules.ai.application.tools.base import Record, Tool, ToolContext, ToolNotFound, serialise
from app.modules.ai.application.tools.read import BY_NAME, TOOLS

__all__ = ["Record", "ToolContext", "ToolResult", "available", "dispatch"]


@dataclass(frozen=True)
class ToolResult:
    tool: str
    ok: bool
    text: str  # one line of JSON for the model
    records: tuple[Record, ...]


def available(role: Role) -> list[Tool]:
    return [t for t in TOOLS if can(role, t.permission)]


def _error(tool: str, message: str) -> ToolResult:
    return ToolResult(tool, False, serialise({"error": message}), ())


def dispatch(ctx: ToolContext, name: str | None, args: dict[str, object]) -> ToolResult:
    """Run one tool for the caller. An unknown tool, a tool the role may not use, bad arguments and a record that does not exist for this
    person each come back as a short error the model reads; nothing is raised and nothing of another workspace is read or logged."""
    tool = BY_NAME.get(name or "")
    if tool is None or not can(ctx.role, tool.permission):
        return _error(name or "", "This tool is not available.")
    try:
        parsed = tool.args.model_validate(args)
    except ValidationError:
        return _error(tool.name, "The arguments are not valid.")
    try:
        out = tool.run(ctx, parsed)
    except ToolNotFound:
        return _error(tool.name, "Not found.")
    return ToolResult(tool.name, True, serialise(out.data), tuple(out.records))
