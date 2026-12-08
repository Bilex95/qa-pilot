"""The seven read tools of Ask QA Pilot (REQ-078): search bugs, read a bug, list test runs, read run results, release readiness, dashboard
numbers and search test cases. Each one calls the application service of the module that owns the data, with the caller's organization,
so it returns only what that person could open by hand. A foreign or unknown id is `ToolNotFound` (the model is told "not found")."""

import uuid
from datetime import UTC, datetime, time, timedelta
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.errors import NotFound
from app.core.pagination import PageParams
from app.modules.ai.application.tools.base import Record, Tool, ToolContext, ToolNotFound, ToolOutput, cut
from app.modules.auth.application import service as auth
from app.modules.bugs.application import detail as bug_detail
from app.modules.bugs.application import reporting as bug_reporting
from app.modules.bugs.application import service as bugs
from app.modules.bugs.domain.filters import BugFilters
from app.modules.bugs.domain.rules import SEVERITIES, STATUSES
from app.modules.projects.application import service as projects
from app.modules.releases.application import service as releases
from app.modules.testing.application import runs as testing_runs
from app.modules.testing.application import service as testing
from app.modules.testing.domain.rules import case_key

Severity = Literal["critical", "high", "medium", "low"]
ResultName = Literal["pass", "fail", "blocked", "skipped", "untested"]
_FAILED: list[ResultName] = ["fail", "blocked"]


class _Args(BaseModel):
    model_config = ConfigDict(extra="ignore")  # a model adds notes; the arguments it needs are checked, the rest is dropped


class SearchBugsArgs(_Args):
    q: str | None = Field(default=None, max_length=100)
    status: list[str] = Field(default_factory=list, max_length=len(STATUSES))
    severity: list[Severity] = Field(default_factory=list, max_length=4)
    open: bool | None = None
    project: str | None = Field(default=None, max_length=6)  # the project key, for example WEB
    limit: int = Field(default=10, ge=1, le=20)


class ReadBugArgs(_Args):
    ref: str = Field(min_length=1, max_length=40)  # a key such as WEB-42 or an id


class ListRunsArgs(_Args):
    status: Literal["in_progress", "completed"] | None = None
    project: str | None = Field(default=None, max_length=6)
    limit: int = Field(default=5, ge=1, le=20)


class RunResultsArgs(_Args):
    ref: str = Field(min_length=1, max_length=40)  # a run key such as R-31 or an id
    result: list[ResultName] = Field(default_factory=lambda: _FAILED.copy(), max_length=5)
    limit: int = Field(default=15, ge=1, le=30)


class ReleaseArgs(_Args):
    release: str | None = Field(default=None, max_length=60)  # a part of the release name; empty means the coming releases


class DashboardArgs(_Args):
    project: str | None = Field(default=None, max_length=6)


class SearchCasesArgs(_Args):
    q: str | None = Field(default=None, max_length=100)
    project: str | None = Field(default=None, max_length=6)
    limit: int = Field(default=10, ge=1, le=20)


def _project_id(ctx: ToolContext, key: str | None) -> uuid.UUID | None:
    """The project of this workspace with that key (any case); an unknown key is "not found", never a guess."""
    if not key:
        return None
    rows, _ = projects.list_projects(ctx.db, ctx.org_id, PageParams(1, 100), include_archived=True)
    found = next((p for p in rows if p.key.upper() == key.strip().upper()), None)
    if found is None:
        raise ToolNotFound
    return found.id


def _names(ctx: ToolContext, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    return {uid: u.full_name for uid, u in auth.get_users_by_ids(ctx.db, [i for i in ids if i]).items()}


# Bugs ---------------------------------------------------------------------------------------------------------------------------------

def _bug_row(s: Any) -> dict[str, Any]:
    return {"key": s.key, "title": cut(s.title, 160), "severity": s.severity, "priority": s.priority, "status": s.status,
            "assignee": s.assignee_name, "sla_breached": s.sla_breached, "updated_at": s.updated_at.isoformat()}


def search_bugs(ctx: ToolContext, a: SearchBugsArgs) -> ToolOutput:
    filters = BugFilters(project_id=_project_id(ctx, a.project), status=[s for s in a.status if s in STATUSES],
                         severity=[s for s in a.severity if s in SEVERITIES], open=a.open, q=a.q or None)
    rows, total = bugs.list_bugs(ctx.db, ctx.org_id, filters, PageParams(1, a.limit))
    summaries = bugs.summaries(ctx.db, ctx.org_id, rows)
    return ToolOutput({"total": total, "shown": len(summaries), "items": [_bug_row(s) for s in summaries]},
                      [Record("bug", s.id, s.key, cut(s.title, 80)) for s in summaries])


def read_bug(ctx: ToolContext, a: ReadBugArgs) -> ToolOutput:
    try:
        bug = bugs.get_bug_by_ref(ctx.db, ctx.org_id, a.ref.strip())
    except NotFound as exc:
        raise ToolNotFound from exc
    summary = bugs.summaries(ctx.db, ctx.org_id, [bug])[0]
    comments, total = bug_detail.list_comments(ctx.db, ctx.org_id, bug.id, PageParams(1, 5))
    people = _names(ctx, {c.author_id for c in comments})
    data = {
        **_bug_row(summary), "description": cut(bug.description, 1200), "steps": [cut(s, 200) for s in bug.steps_to_reproduce[:10]],
        "expected_result": cut(bug.expected_result, 400), "actual_result": cut(bug.actual_result, 400), "reporter": summary.reporter_name,
        "created_at": bug.created_at.isoformat(), "comments_total": total,
        "latest_comments": [{"by": people.get(c.author_id, ""), "at": c.created_at.isoformat(), "text": cut(c.body, 300)}
                            for c in comments],
    }
    return ToolOutput(data, [Record("bug", bug.id, bug.key, cut(bug.title, 80))])


# Test runs ----------------------------------------------------------------------------------------------------------------------------

def list_test_runs(ctx: ToolContext, a: ListRunsArgs) -> ToolOutput:
    rows, total = testing_runs.list_runs(ctx.db, ctx.org_id, PageParams(1, a.limit), project_id=_project_id(ctx, a.project),
                                         status=a.status, release_id=None)
    items = testing_runs.summaries(ctx.db, ctx.org_id, rows)
    data = {"total": total, "shown": len(items), "items": [
        {"key": r.key, "name": cut(r.name, 120), "status": r.status, "pass_rate": r.pass_rate, "total": r.total,
         "counts": r.counts.model_dump(by_alias=True), "release": r.release_name, "environment": r.environment,
         "started_at": r.started_at.isoformat(), "completed_at": r.completed_at.isoformat() if r.completed_at else None} for r in items]}
    return ToolOutput(data, [Record("run", r.id, r.key, cut(r.name, 80)) for r in items])


def read_run_results(ctx: ToolContext, a: RunResultsArgs) -> ToolOutput:
    try:
        run = testing_runs.get_run_by_ref(ctx.db, ctx.org_id, a.ref.strip())
    except NotFound as exc:
        raise ToolNotFound from exc
    summary = testing_runs.summaries(ctx.db, ctx.org_id, [run])[0]
    results, _, filed = testing_runs.results_with_people(ctx.db, ctx.org_id, run)
    wanted = [r for r in results if r.result in a.result]
    items = [{"case": r.case_key, "title": cut(r.case_title, 120), "result": r.result, "failed_step": r.failed_step_index,
              "actual_result": cut(r.actual_result, 240), "note": cut(r.note, 240), "bugs": [key for _, key in filed.get(r.id, [])]}
             for r in wanted[:a.limit]]
    data = {"run": summary.key, "name": cut(summary.name, 120), "status": summary.status, "pass_rate": summary.pass_rate,
            "counts": summary.counts.model_dump(by_alias=True), "matching": len(wanted), "items": items}
    return ToolOutput(data, [Record("run", run.id, summary.key, cut(summary.name, 80))])


# Releases and dashboard ---------------------------------------------------------------------------------------------------------------

def release_readiness(ctx: ToolContext, a: ReleaseArgs) -> ToolOutput:
    if a.release:
        rows, _ = releases.list_releases(ctx.db, ctx.org_id, PageParams(1, 100), project_id=None, status=None)
        needle = a.release.strip().lower()
        picked = [r for r in rows if needle in r.name.lower()][:5]
        if not picked:
            raise ToolNotFound
        found = list(zip(picked, releases.evaluate_many(ctx.db, ctx.org_id, picked).values(), strict=True))
    else:
        found = releases.unreleased_readiness(ctx.db, ctx.org_id, None, limit=5)
    items = [{"name": r.name, "status": r.status, "target_date": r.target_date.isoformat() if r.target_date else None,
              "readiness": e.verdict.status, "reasons": [cut(x, 200) for x in e.verdict.reasons], "open_total": e.open_total,
              "open_by_severity": dict(e.open_by_severity), "linked_bugs": e.linked_bugs, "pass_rate": e.pass_rate,
              "linked_runs": e.linked_runs, "runs_in_progress": e.runs_in_progress} for r, e in found]
    return ToolOutput({"items": items}, [Record("release", r.id, r.name, cut(r.name, 80)) for r, _ in found])


def dashboard_numbers(ctx: ToolContext, a: DashboardArgs) -> ToolOutput:
    project_id = _project_id(ctx, a.project)
    counts = bug_reporting.headline(ctx.db, ctx.org_id, project_id, ctx.user_id)
    rate, runs = testing_runs.pass_rate_since(ctx.db, ctx.org_id, project_id, _midnight_days_ago(6))
    data = {"open_bugs": counts["open"], "finished_bugs": counts["finished"], "critical_untriaged": counts["critical_untriaged"],
            "sla_breached": counts["sla_breached"], "assigned_to_me": counts["mine"],
            "open_by_severity": bug_reporting.open_by_severity(ctx.db, ctx.org_id, project_id),
            "pass_rate_last_7_days": rate, "runs_last_7_days": runs,
            "top_components": [{"name": cut(n, 60), "open": c} for n, c in bug_reporting.top_components(ctx.db, ctx.org_id, project_id)],
            "coming_releases": [{"name": r.name, "readiness": e.verdict.status}
                                for r, e in releases.unreleased_readiness(ctx.db, ctx.org_id, project_id, limit=5)]}
    return ToolOutput(data, [])


def _midnight_days_ago(days: int) -> datetime:
    return datetime.combine(bug_reporting.today() - timedelta(days=days), time.min, tzinfo=UTC)


# Test cases ---------------------------------------------------------------------------------------------------------------------------

def search_test_cases(ctx: ToolContext, a: SearchCasesArgs) -> ToolOutput:
    found = testing.search_cases(ctx.db, ctx.org_id, text=a.q or None, project_id=_project_id(ctx, a.project), limit=a.limit)
    items = [{"key": case_key(c.number), "title": cut(c.title, 160), "type": c.case_type, "priority": c.priority, "suite": cut(s.name, 60),
              "tags": [cut(t, 30) for t in c.tags[:5]], "steps": len(c.steps)} for c, s in found]
    return ToolOutput({"shown": len(items), "items": items}, [Record("case", c.id, case_key(c.number), cut(c.title, 80)) for c, _ in found])


TOOLS: tuple[Tool, ...] = (
    Tool("search_bugs",
         "Find bugs. Arguments: q (words in the title or text), status (list), severity (list of critical, high, medium, low), "
         "open (true for unfinished bugs), project (project key), limit (1 to 20). Returns the total and the first matches.",
         "bug.read", SearchBugsArgs, search_bugs),
    Tool("read_bug", "Read one bug with its steps and latest comments. Arguments: ref (a key such as WEB-42).",
         "bug.read", ReadBugArgs, read_bug),
    Tool("list_test_runs",
         "List the newest test runs. Arguments: status (in_progress or completed), project (project key), limit (1 to 20).",
         "test.read", ListRunsArgs, list_test_runs),
    Tool("read_run_results",
         "Read the results of one test run, failed and blocked cases first by default. Arguments: ref (a run key such as R-31), "
         "result (list of pass, fail, blocked, skipped, untested), limit.",
         "test.read", RunResultsArgs, read_run_results),
    Tool("release_readiness",
         "Read the readiness of a release (ready, at_risk or blocked) with the reasons and the open bug numbers. "
         "Arguments: release (part of the name; leave out for the coming releases).",
         "release.read", ReleaseArgs, release_readiness),
    Tool("dashboard_numbers",
         "Read the dashboard numbers: open bugs by severity, untriaged critical bugs, SLA breaches, the pass rate of the last 7 days, "
         "top components. Arguments: project (project key, optional).",
         "dashboard.read", DashboardArgs, dashboard_numbers),
    Tool("search_test_cases", "Find test cases by title. Arguments: q, project (project key), limit (1 to 20).",
         "test.read", SearchCasesArgs, search_test_cases),
)
BY_NAME = {t.name: t for t in TOOLS}
