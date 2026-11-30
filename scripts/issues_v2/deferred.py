"""Work that is part of the register but deliberately not built in Stages 8 to 11B (D-113, BL-066).

Deferred ids are not orphans: build_issues_v2.py lists them as deferred in the coverage section, and the check fails if
one of them is closed by an issue after all, or if the requirement register does not say "Deferred" for it.
Issue numbers I-81 and I-82 are retired, not reused, so every other issue keeps its id.
"""

DEFERRED_ISSUES = {
    81: "Jira Cloud: connect and link bugs to Jira issues (REQ-175, API-336)",
    82: "Jira: two way sync of status and comments with conflict rules (REQ-176, API-342)",
}
DEFERRED_REQS = ["REQ-175", "REQ-176"]
DEFERRED_APIS = ["API-336", "API-342"]
DEFERRED_BACKLOG = "BL-066"
DEFERRED_DECISION = "D-113"
