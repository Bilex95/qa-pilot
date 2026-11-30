"""Version 2 API conventions guard (REQ-218, D-103). Run alone:  python scripts/check_conventions.py   (exit 0 when it holds).
`check_traceability.py` runs it too, and CI runs it on every push.

It counts the 212 new endpoints (API-155 to API-366) in the inventory. Every one that is built, meaning a route with the same method and
path exists in the backend code, must have:
  * an entry in the committed frontend/openapi.json and in frontend/src/lib/api/schema.d.ts (the contract is not stale);
  * the error envelope on every declared error response, including 429 and 410 (no bare FastAPI error shape);
  * Postman requests named with its id: a happy one, a forbidden one (unless every member may call it) and a cross tenant one.
An endpoint that is not built yet is skipped and counted in the printed summary, never passed silently.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V2_FIRST, V2_LAST = 155, 366
METHODS = ("get", "post", "put", "patch", "delete")
ROUTE_RE = re.compile(r'@router\.(get|post|put|patch|delete)\(\s*"([^"]+)"')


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


def check() -> tuple[list[str], dict[str, int]]:
    """(problems, counts)."""
    problems: list[str] = []
    rows = inventory_rows()
    ids = {r[0] for r in rows}
    expected = {f"API-{n:03d}" for n in range(V2_FIRST, V2_LAST + 1)}
    if ids != expected:
        problems.append(f"the v2 inventory has {len(ids)} endpoints, expected {len(expected)}; differs by {sorted(ids ^ expected)[:10]}")

    built_routes = {(m, norm(p)) for src in (ROOT / "backend" / "app").rglob("routes*.py")
                    for m, p in ROUTE_RE.findall(src.read_text(encoding="utf-8"))}
    openapi = json.loads((ROOT / "frontend" / "openapi.json").read_text(encoding="utf-8"))
    spec = {(m, norm(p)): (p, op) for p, ops in openapi["paths"].items() for m, op in ops.items() if m in METHODS}
    types_text = (ROOT / "frontend" / "src" / "lib" / "api" / "schema.d.ts").read_text(encoding="utf-8")
    collection = json.loads((ROOT / "postman" / "qa-pilot.postman_collection.json").read_text(encoding="utf-8"))
    names = request_names(collection["item"])

    built = [r for r in rows if (r[1].lower(), norm(r[2])) in built_routes]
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
    return problems, {"inventory": len(ids), "built": len(built), "skipped": len(ids) - len(built)}


def run() -> int:
    problems, n = check()
    print(f"Version 2 endpoints: {n['inventory']} in the inventory, {n['built']} built and checked (OpenAPI, error envelope, Postman), "
          f"{n['skipped']} not built yet (skipped, not passed)")
    if problems:
        print(f"FAIL: {len(problems)} convention problem(s)")
        for p in problems:
            print(f"  - {p}")
        return 1
    print("PASS: every built v2 endpoint is in the contract, uses the error envelope and has its Postman requests")
    return 0


if __name__ == "__main__":
    sys.exit(run())
