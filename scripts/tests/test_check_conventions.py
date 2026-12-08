"""Tests of the conventions guard rule (owner, 30 Nov 2026, D-125): run with `python -m unittest discover scripts/tests`.

* an endpoint absent from the code is counted as skipped, and nothing about it is checked
* an implemented endpoint is never counted as skipped
* a planted implemented endpoint that breaks a convention (not in the contract, bare error shape, no Postman request) fails the guard
* with the real app (only when the backend requirements are installed): API-234, API-235 and API-366 are found as built
"""

import importlib.util
import sys
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SCRIPTS))

import check_conventions as cc  # noqa: E402

ROWS = cc.inventory_rows()
TARGET = next(r for r in ROWS if r[0] == "API-366")  # any v2 row works; this one is an Org Admin only GET
TARGET_KEY = (TARGET[1].lower(), cc.norm(TARGET[2]))


def good_spec() -> dict:
    """OpenAPI with TARGET declared and every error response in the envelope."""
    raw = TARGET[2].strip("` ").replace("{O}", "/api/v1/orgs/{org_id}")
    return {"paths": {raw: {TARGET[1].lower(): {"responses": {"200": {}, "403": {"content": {"application/json": {"schema": {"$ref": "#/ErrorResponse"}}}}}}}}}, raw


def run_check(routes: set, openapi: dict, types_text: str, names: list[str]) -> tuple[list[str], dict[str, int]]:
    return cc.check(routes=routes, rows=ROWS, openapi=openapi, types_text=types_text, names=names)


class SkippedOnlyWhenAbsent(unittest.TestCase):
    def test_endpoint_absent_from_the_code_is_skipped_and_not_checked(self) -> None:
        problems, n = run_check(set(), {"paths": {}}, "", [])
        self.assertEqual(problems, [])  # skipped endpoints raise no problem
        self.assertEqual((n["built"], n["skipped"], n["inventory"]), (0, 212, 212))

    def test_implemented_endpoint_is_never_counted_as_skipped(self) -> None:
        _, n = run_check({TARGET_KEY}, {"paths": {}}, "", [])
        self.assertEqual((n["built"], n["skipped"]), (1, 211))
        self.assertEqual(n["built"] + n["skipped"], n["inventory"])

    def test_every_route_in_the_inventory_moves_from_skipped_to_checked(self) -> None:
        keys = {(r[1].lower(), cc.norm(r[2])) for r in ROWS}
        _, n = run_check(keys, {"paths": {}}, "", [])
        self.assertEqual((n["built"], n["skipped"]), (212, 0))


class ImplementedEndpointIsChecked(unittest.TestCase):
    def test_planted_endpoint_missing_from_the_contract_fails(self) -> None:
        problems, _ = run_check({TARGET_KEY}, {"paths": {}}, "", [])
        self.assertTrue(any("API-366" in p and "openapi.json" in p for p in problems), problems)

    def test_planted_endpoint_with_a_bare_error_shape_fails(self) -> None:
        spec, raw = good_spec()
        spec["paths"][raw][TARGET[1].lower()]["responses"]["429"] = {"content": {"application/json": {"schema": {"$ref": "#/HTTPValidationError"}}}}
        problems, _ = run_check({TARGET_KEY}, spec, f'"{raw}"', ["API-366 happy", "API-366 forbidden", "API-366 cross tenant"])
        self.assertTrue(any("429" in p and "error envelope" in p for p in problems), problems)

    def test_planted_endpoint_without_postman_requests_fails(self) -> None:
        spec, raw = good_spec()
        problems, _ = run_check({TARGET_KEY}, spec, f'"{raw}"', [])
        self.assertTrue(any("no Postman request" in p for p in problems), problems)

    def test_planted_endpoint_with_everything_passes(self) -> None:
        spec, raw = good_spec()
        problems, n = run_check({TARGET_KEY}, spec, f'"{raw}"', ["API-366 happy", "API-366 forbidden", "API-366 cross tenant"])
        self.assertEqual(problems, [])
        self.assertEqual(n["built"], 1)


@unittest.skipUnless(importlib.util.find_spec("fastapi") and importlib.util.find_spec("sqlalchemy"), "backend requirements not installed")
class RealRoutes(unittest.TestCase):
    def test_routes_come_from_the_app_and_cover_new_endpoints(self) -> None:
        routes = cc.code_routes()
        by_id = {r[0]: (r[1].lower(), cc.norm(r[2])) for r in ROWS}
        for api_id in ("API-234", "API-235", "API-366"):
            self.assertIn(by_id[api_id], routes, api_id)


if __name__ == "__main__":
    unittest.main()
