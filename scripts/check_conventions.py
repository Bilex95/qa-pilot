"""Version 2 API conventions guard (REQ-218, D-103). Run alone:  python scripts/check_conventions.py   (exit 0 when it holds).
`check_traceability.py` runs it too, and CI runs it on every push.

It counts the 212 new endpoints (API-155 to API-366) in the inventory. Every one that is built, meaning a route with the same method and
path exists in the backend code, must have:
  * an entry in the committed frontend/openapi.json and in frontend/src/lib/api/schema.d.ts (the contract is not stale);
  * the error envelope on every declared error response, including 429 and 410 (no bare FastAPI error shape);
  * Postman requests named with its id: a happy one, a forbidden one (unless every member may call it) and a cross tenant one.
An endpoint is skipped ONLY while its route does not exist in the app (owner rule, 30 Nov 2026, D-125). "Exists" is read from the
real FastAPI routes (`app.routes`), not from a list or a text scan, so a newly built endpoint is checked automatically.
The summary prints "checked N, skipped M of 212". Tests: scripts/tests/test_check_conventions.py.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V2_FIRST, V2_LAST = 155, 366
METHODS = ("get", "post", "put", "patch", "delete")


def norm(path: str) -> str:
    """One spelling for an inventory path ({O}/x/{id}) and a code path (/orgs/{org_id}/x/{id}): /api/v1/orgs/{}/x/{}."""
    path = path.strip("` ").replace("{O}", "/api/v1/orgs/{}")
    if path.startswith("/orgs/"):
        path = "/api/v1" + path
    elif path.startswith("/") and not path.startswith("/api/v1"):
        path = "/api/v1" + path
    return re.sub(r"\{[^}]+\}", "{}", path)


def inventory_rows() -> list[list[str]]:
    out = []
    for line in (ROOT / "docs" / "requirements" / "API_INVENTORY.md").read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")] if line.startswith("| API-") else []
        if cells and re.fullmatch(r"API-\d{3}", cells[0]) and V2_FIRST <= int(cells[0][4:]) <= V2_LAST and cells[1].lower() in METHODS:
            out.append(cells)
    return out


def request_names(items: list[dict]) -> list[str]:
    names: list[str] = []
    for item in items:
        names += request_names(item["item"]) if "item" in item else [item["name"]]
    return names


def code_routes() -> set[tuple[str, str]]:
    """The (method, normalised path) of every route the FastAPI app really serves. Read from the live app, never from a
    hand kept list or a text scan, so an endpoint counts as built the moment it is mounted. Fails closed: if the app cannot be
    imported (the backend requirements are missing) the guard stops with exit 2 instead of skipping everything."""
    sys.path.insert(0, str(ROOT / "backend"))
    try:
        from fastapi.routing import APIRoute

        from app.main import app
    except Exception as exc:  # noqa: BLE001  (any import failure must stop the guard, not pass it)
        print(f"FAIL: cannot import the backend app to list its routes ({type(exc).__name__}: {exc}); "
              "install backend/requirements.txt or run inside the backend container", file=sys.stderr)
        raise SystemExit(2) from exc
    # `app.routes` holds lazy included router objects in current FastAPI, so the schema generated live from the app (not the committed
    # file) is the public way to list every mounted route; routes the schema hides are added from the plain route list.
    found = {(m, norm(p)) for p, ops in app.openapi()["paths"].items() for m in ops if m in METHODS}
    found |= {(m.lower(), norm(r.path)) for r in app.routes if isinstance(r, APIRoute) for m in r.methods if m.lower() in METHODS}
    return found


def check(routes: set[tuple[str, str]] | None = None, rows: list[list[str]] | None = None, openapi: dict | None = None,
          types_text: str | None = None, names: list[str] | None = None) -> tuple[list[str], dict[str, int]]:
    """(problems, counts). Rule (owner, 30 Nov 2026): an endpoint is skipped ONLY while its route does not exist in the app;
    once the route exists it is always checked. The arguments let the tests plant data; the real run reads everything itself."""
    problems: list[str] = []
    rows = inventory_rows() if rows is None else rows
    ids = {r[0] for r in rows}
    expected = {f"API-{n:03d}" for n in range(V2_FIRST, V2_LAST + 1)}
    if ids != expected:
        problems.append(f"the v2 inventory has {len(ids)} endpoints, expected {len(expected)}; differs by {sorted(ids ^ expected)[:10]}")

    built_routes = code_routes() if routes is None else routes
    if openapi is None:
        openapi = json.loads((ROOT / "frontend" / "openapi.json").read_text(encoding="utf-8"))
    spec = {(m, norm(p)): (p, op) for p, ops in openapi["paths"].items() for m, op in ops.items() if m in METHODS}
    if types_text is None:
        types_text = (ROOT / "frontend" / "src" / "lib" / "api" / "schema.d.ts").read_text(encoding="utf-8")
    if names is None:
        collection = json.loads((ROOT / "postman" / "qa-pilot.postman_collection.json").read_text(encoding="utf-8"))
        names = request_names(collection["item"])

    built = [r for r in rows if (r[1].lower(), norm(r[2])) in built_routes]
    skipped_ids = [r[0] for r in rows if (r[1].lower(), norm(r[2])) not in built_routes]
    assert not {r[0] for r in built} & set(skipped_ids)  # an implemented endpoint is never counted as skipped
    for r in built:
        api_id, method, path, permission = r[0], r[1].lower(), norm(r[2]), r[3].lower()
        if (method, path) not in spec:
            problems.append(f"{api_id} is built but missing from frontend/openapi.json: regenerate the contract (scripts/api-types)")
            continue
        raw_path, op = spec[(method, path)]
        if f'"{raw_path}"' not in types_text:
            problems.append(f"{api_id}: frontend/src/lib/api/schema.d.ts is stale (no {raw_path})")
        for code, resp in op.get("responses", {}).items():
            if code.isdigit() and int(code) >= 400 and "ErrorResponse" not in json.dumps(resp.get("content", {})):
                problems.append(f"{api_id}: the declared {code} response is not the error envelope (use errors({code}) from app.core.schemas)")
        named = [n for n in names if api_id in n]
        if not named:
            problems.append(f"{api_id} is built but has no Postman request (edit postman/build_collection.py)")
            continue
        public = "public" in permission
        if not public and not any("cross tenant" in n for n in named):
            problems.append(f"{api_id} has no Postman cross tenant request")
        if not public and not any(w in permission for w in ("all", "any", "member")) and not any("forbidden" in n for n in named):
            problems.append(f"{api_id} has no Postman forbidden request")
    return problems, {"inventory": len(ids), "built": len(built), "skipped": len(skipped_ids)}


def run() -> int:
    problems, n = check()
    print(f"checked {n['built']}, skipped {n['skipped']} of {n['inventory']} (checked: route exists in the app, so contract, error envelope "
          f"and Postman are verified; skipped: route not in the code yet, never passed silently)")
    if problems:
        print(f"FAIL: {len(problems)} convention problem(s)")
        for p in problems:
            print(f"  - {p}")
        return 1
    print("PASS: every built v2 endpoint is in the contract, uses the error envelope and has its Postman requests")
    return 0


if __name__ == "__main__":
    sys.exit(run())
