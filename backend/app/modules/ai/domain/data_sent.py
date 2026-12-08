"""What each AI feature sends to the model (REQ-095, API-254): one table, the single source for the settings screen. Each entry is the
name of a data tag of the prompt and a plain label. A test calls every feature and compares the tags of the real prompt with this table,
so the screen cannot drift from what is sent (a new tag in a builder fails that test until it is listed here). Pure."""

from dataclasses import dataclass

from app.modules.ai.domain.prompt import PERSONAL_INSTRUCTION_TAG, WORKSPACE_INSTRUCTION_TAG


@dataclass(frozen=True)
class Sent:
    tag: str  # the data tag in the prompt
    label: str  # the words shown to an admin


# The standing instructions, when set, go with every request that reaches a model (REQ-082).
INSTRUCTIONS = (
    Sent(WORKSPACE_INSTRUCTION_TAG, "Workspace instruction, when one is set"),
    Sent(PERSONAL_INSTRUCTION_TAG, "Your own instruction, when one is set"),
)

DATA_SENT: dict[str, tuple[Sent, ...]] = {
    "bug_writer": (
        Sent("bug_notes", "The notes you typed"), Sent("log", "The log you pasted, when there is one (last 300 lines)"),
        Sent("project_components", "Names of the project's components"),
        Sent("project_environments", "Names of the project's environments"),
    ),
    "explain_log": (Sent("log", "The log you pasted (last 300 lines)"),),
    "triage": (
        Sent("bug_title", "Bug title"), Sent("bug_description", "Bug description"), Sent("bug_steps", "Steps to reproduce"),
        Sent("bug_actual_result", "Actual result"), Sent("bug_environment", "Environment name"),
        Sent("project_components", "Names of the project's components"), Sent("component_descriptions", "Descriptions of the components"),
    ),
    "duplicates": (),  # compared on QA Pilot's own server, no model (D-013)
    "test_cases": (
        Sent("story", "The story you typed"), Sent("project_components", "Names of the project's components"),
        Sent("case_count", "How many cases you asked for"),
    ),
    "release_summary": (
        Sent("release_name", "Release name"), Sent("release_numbers", "Readiness, bug and test run numbers"),
        Sent("readiness_reasons", "Why the release is ready or blocked"),
        Sent("open_critical_and_high_bugs", "Key, severity, status and title of open critical and high bugs"),
        Sent("test_runs", "Name, status and pass rate of linked test runs"),
    ),
    "ask": (
        Sent("question", "Your question"), Sent("history", "The earlier messages of this chat (last 20)"),
        Sent("page_context", "The page you are on and the record in view"),
        Sent("tool_results", "What the read tools returned for your role (bugs, runs, releases, cases, dashboard numbers)"),
        Sent("tool_budget", "How many tool steps are left"), Sent("can_propose", "Whether your role may get proposal cards"),
    ),
    "report": (),  # report drafts are not built yet; nothing is sent
}

# Features that never reach a model send nothing: no instruction either.
NO_MODEL = frozenset({"duplicates", "report"})


def fields_for(feature: str) -> tuple[Sent, ...]:
    """Everything a feature may send, instructions included for the features that call a model."""
    return DATA_SENT[feature] + (() if feature in NO_MODEL else INSTRUCTIONS)
