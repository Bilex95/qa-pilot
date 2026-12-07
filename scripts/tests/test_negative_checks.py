"""Negative tests for every gate check at the wrapper level (owner request, after the layout check once got an unconditional exit(0): 3710b46).

Each test feeds a check, or the script that runs it and writes its gate marker, a KNOWN BAD input and asserts a non zero exit (where the
wrapper owns the exit code) AND no marker. Where the real command is too heavy for a unit test (pytest, Newman, docker, npm) a stub with the
same name sits first on the PATH, so the real wrapper, the real gate-marker.sh and the real output readers run. The browser checks (layout,
axe) have fixture tests in test_negative_browser.py. Positive controls prove each stub setup can pass, so a test is never green because the
whole setup is broken.

  pytest      scripts/ci-pytest.sh          stub pytest: failures, a swallowed exit, no tests ran, a partial run, a timeout
  newman      scripts/ci-newman.sh          stub docker and npx: failed assertions, a swallowed exit, an empty run, a failed reseed, no password
  frontend    scripts/frontend-gate.sh      stub docker and prechecks: lint, typecheck, build and prechecks failing
              scripts/ci-frontend-prechecks.sh  one stubbed step failing at a time, and the REAL hex lint on a planted bad hex
  flows       scripts/ci-flows.sh           real node: a failing script, a missing script, one of two failing, an empty run
  axe         scripts/ci-flows.sh           the axe marker is read from the script's own PASS line (none, zero scans, PASS with exit 1)
  conventions scripts/conventions.sh        stub docker: the guard failing, its tests failing, no PASS line, zero endpoints checked
  all         scripts/gate-marker.sh        every check, five bad outputs each
  guard       scripts/gate-guard.sh         invalid markers; safe-push.sh calls it with a hard failure
  exit(0)     a static scan: no gate check script may exit 0 unconditionally (3710b46)
"""
import re
import sys
import unittest
from pathlib import Path

from negative_support import BASH, NODE, ROOT, SCRIPTS, Sandbox

NEWMAN_TABLE = "| requests | {r} | {rf} |\n| assertions | {a} | {af} |\n"
GOOD_OUT = {
    "pytest": "..\n5 passed in 1.2s\n",
    "newman": "BASELINE RESEED: ran (x)\n" + NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0),
    "layout": "Checked 3 screen and popup states at 390, 1440\nPASS: nothing outside the screen\n",
    "axe": "PASS: no axe violations (WCAG) in 4 scans: every screen\n",
    "conventions": "checked 3, skipped 1 of 4\nPASS: every built v2 endpoint\n",
}
# bad outputs per check: (label, exit code, output text or None for a missing file)
BAD_OUT = {
    "pytest": [
        ("exit 1 with a green looking summary", "1", GOOD_OUT["pytest"]),
        ("exit 0 but the summary shows a failure", "0", "1 failed, 4 passed in 1s\n"),
        ("exit 0 but the summary shows an error", "0", "4 passed, 1 error in 1s\n"),
        ("exit 0 with no tests run (no pass count)", "0", "no tests ran in 0.01s\n"),
        ("exit 0 with 0 passed", "0", "0 passed in 0.01s\n"),
        ("exit 0 and an empty file", "0", ""),
        ("exit 0 and no output file", "0", None),
    ],
    "newman": [
        ("exit 1 with a clean table", "1", GOOD_OUT["newman"]),
        ("exit 0 but a request failed", "0", "BASELINE RESEED: ran (x)\n" + NEWMAN_TABLE.format(r=5, rf=1, a=9, af=0)),
        ("exit 0 but an assertion failed", "0", "BASELINE RESEED: ran (x)\n" + NEWMAN_TABLE.format(r=5, rf=0, a=9, af=2)),
        ("exit 0 with a clean table but no reseed line", "0", NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0)),
        ("exit 0 with zero requests", "0", "BASELINE RESEED: ran (x)\n" + NEWMAN_TABLE.format(r=0, rf=0, a=0, af=0)),
        ("exit 0 with no table at all", "0", "BASELINE RESEED: ran (x)\n"),
        ("exit 0 and no output file", "0", None),
    ],
    "layout": [
        ("exit 1 with a PASS line", "1", GOOD_OUT["layout"]),
        ("exit 0 with a FAIL result and no PASS line", "0", "Checked 3 screen and popup states at 390\nFAIL: 2 problem(s)\n"),
        ("exit 0 with PASS but no Checked line", "0", "PASS: nothing outside the screen\n"),
        ("exit 0 with PASS and 0 states checked", "0", "Checked 0 screen and popup states at 390\nPASS: nothing outside the screen\n"),
        ("exit 0 and an empty file", "0", ""),
        ("exit 0 and no output file", "0", None),
    ],
    "axe": [
        ("exit 1 with a PASS line", "1", GOOD_OUT["axe"]),
        ("exit 0 with a FAIL result", "0", "FAIL: 3 violation(s) in 86 scans\n"),
        ("exit 0 with PASS and 0 scans", "0", "PASS: no axe violations (WCAG) in 0 scans: every screen\n"),
        ("exit 0 with PASS but no scan count", "0", "PASS: no axe violations (WCAG)\n"),
        ("exit 0 and an empty file", "0", ""),
        ("exit 0 and no output file", "0", None),
    ],
    "conventions": [
        ("exit 1 with a PASS line", "1", GOOD_OUT["conventions"]),
        ("exit 0 with a FAIL result", "0", "checked 3, skipped 1\nFAIL: 1 endpoint breaks a convention\n"),
        ("exit 0 with PASS and checked 0", "0", "checked 0, skipped 4 of 4\nPASS: every built v2 endpoint\n"),
        ("exit 0 with PASS but no checked line", "0", "PASS: every built v2 endpoint\n"),
        ("exit 0 and an empty file", "0", ""),
        ("exit 0 and no output file", "0", None),
    ],
}


@unittest.skipUnless(BASH, "bash is not installed")
class MarkerReadersRefuseBadOutput(Sandbox):
    """gate-marker.sh from-file: every check, bad results. A stale clean marker must be removed, not left standing."""

    def feed(self, check, code, text):
        gate = self.repo / ".gate"
        gate.mkdir(exist_ok=True)
        out = gate / "out.txt"
        out.unlink(missing_ok=True)
        if text is not None:
            out.write_bytes(text.encode("utf-8"))
        return self.bash("gate-marker.sh", "from-file", check, code, ".gate/out.txt")

    def test_a_good_output_writes_a_marker(self):  # positive control for the table below
        for check, text in GOOD_OUT.items():
            with self.subTest(check=check):
                code, out = self.feed(check, "0", text)
                self.assertEqual(code, 0, out)
                self.assertTrue(self.has_marker(check), out)

    def test_bad_outputs_write_no_marker_and_remove_an_old_one(self):
        for check, cases in BAD_OUT.items():
            for label, code, text in cases:
                with self.subTest(check=check, case=label):
                    self.plant_marker(check)
                    self.feed(check, code, text)
                    self.assertFalse(self.has_marker(check), f"{check}: {label} still left a marker")

    def test_flows_and_frontend_have_no_output_reader_so_a_from_file_pass_writes_nothing(self):
        for check in ("flows", "frontend"):
            with self.subTest(check=check):
                self.feed(check, "0", "PASS everything\n")
                self.assertFalse(self.has_marker(check))
                self.plant_marker(check)
                self.feed(check, "1", "PASS everything\n")
                self.assertFalse(self.has_marker(check))

    def test_a_write_with_no_count_a_zero_count_or_text_removes_the_marker(self):
        for check in ("pytest", "newman", "frontend", "layout", "axe", "flows", "conventions"):
            for bad in ("", "0", "abc", "-3"):
                with self.subTest(check=check, count=bad):
                    self.plant_marker(check)
                    self.bash("gate-marker.sh", "write", check, bad, "")
                    self.assertFalse(self.has_marker(check))


@unittest.skipUnless(BASH, "bash is not installed")
class GuardRefusesInvalidMarkers(Sandbox):
    def all_valid(self):
        for c in ("pytest", "frontend", "axe", "conventions"):
            self.bash("gate-marker.sh", "write", c, "5", "")
        self.bash("gate-marker.sh", "write", "layout", "5", "widths=390,1440")
        self.bash("gate-marker.sh", "write", "flows", "1", "smoke-login")
        gate = self.repo / ".gate"
        (gate / "n.txt").write_text("BASELINE RESEED: ran (x)\n" + NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0))
        self.bash("gate-marker.sh", "from-file", "newman", "0", ".gate/n.txt")

    def guard(self):
        return self.bash("gate-guard.sh", "check", "HEAD")

    def test_control_all_valid_passes(self):
        self.all_valid()
        self.assertEqual(self.guard()[0], 0, self.guard()[1])

    def test_a_marker_with_a_zero_or_text_count_is_invalid(self):
        for bad in ("0", "abc", ""):
            with self.subTest(count=bad):
                self.all_valid()
                m = self.marker_path("pytest")
                m.write_text(re.sub(r"(?m)^count=.*$", f"count={bad}", m.read_text()))
                code, out = self.guard()
                self.assertEqual(code, 1)
                self.assertIn("pytest: INVALID marker", out)

    def test_a_marker_that_names_another_check_is_invalid(self):
        self.all_valid()
        m = self.marker_path("axe")
        m.write_text(m.read_text().replace("check=axe", "check=pytest"))
        code, out = self.guard()
        self.assertEqual(code, 1)
        self.assertIn("axe: INVALID marker", out)

    def test_a_marker_from_a_commit_that_is_not_in_history_is_stale(self):
        self.all_valid()
        m = self.marker_path("conventions")
        m.write_text(re.sub(r"(?m)^commit=.*$", "commit=" + "0" * 40, m.read_text()))
        code, out = self.guard()
        self.assertEqual(code, 1)
        self.assertIn("conventions: STALE", out)

    def test_a_marker_edited_to_look_clean_after_a_dirty_run_still_fails_on_the_tree(self):
        self.all_valid()
        self.add_file("scratch.txt", "uncommitted\n")
        code, out = self.guard()
        self.assertEqual(code, 1)
        self.assertIn("working tree: NOT CLEAN", out)

    def test_safe_push_runs_the_guard_and_stops_when_it_fails(self):
        text = (SCRIPTS / "safe-push.sh").read_text(encoding="utf-8")
        self.assertRegex(text, r'gate-guard\.sh" check "\$GATE_BASE" \|\| fail ')
        # the check-gates shortcut exits only after the guard passed, and the real push path comes later
        self.assertLess(text.index('gate-guard.sh" check'), text.index("CHECK GATES: markers verified"))


@unittest.skipUnless(BASH, "bash is not installed")
class PytestWrapper(Sandbox):
    COPY = Sandbox.COPY + ("ci-pytest.sh",)

    def setUp(self):
        super().setUp()
        (self.repo / "backend").mkdir()
        (self.repo / "backend" / "keep.txt").write_text("x")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "backend dir")
        self.stub("pytest", 'printf "%s\\n" "${STUB_OUT:-}"\n[ -z "${STUB_SLEEP:-}" ] || exec sleep "$STUB_SLEEP"\nexit "${STUB_CODE:-0}"\n')

    def run_pytest(self, out, code, *args, env=None):
        e = {"STUB_OUT": out, "STUB_CODE": str(code)}
        e.update(env or {})
        return self.bash("ci-pytest.sh", *args, env=e)

    def test_control_a_passing_run_writes_the_marker(self):
        rc, out = self.run_pytest("7 passed in 1s", 0)
        self.assertEqual(rc, 0, out)
        self.assertTrue(self.has_marker("pytest"))
        self.assertIn("count=7", self.marker_path("pytest").read_text())

    def test_failing_tests_exit_non_zero_and_leave_no_marker(self):
        self.plant_marker("pytest")
        rc, _ = self.run_pytest("1 failed, 6 passed in 1s", 1)
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("pytest"))

    def test_a_swallowed_exit_code_with_a_failure_summary_leaves_no_marker(self):
        self.plant_marker("pytest")
        self.run_pytest("1 failed, 6 passed in 1s", 0)
        self.assertFalse(self.has_marker("pytest"))

    def test_no_tests_ran_leaves_no_marker(self):
        self.plant_marker("pytest")
        self.run_pytest("no tests ran in 0.01s", 0)
        self.assertFalse(self.has_marker("pytest"))

    def test_a_partial_run_never_writes_a_marker(self):
        self.run_pytest("7 passed in 1s", 0, "some/test_file.py")
        self.assertFalse(self.has_marker("pytest"))
        self.plant_marker("pytest")
        self.run_pytest("7 passed in 1s", 0, "-x")
        self.assertFalse(self.has_marker("pytest"))

    def test_a_timeout_exits_non_zero_and_leaves_no_marker(self):
        self.plant_marker("pytest")
        rc, _ = self.run_pytest("7 passed in 1s", 0, env={"STUB_SLEEP": "20", "PYTEST_TIMEOUT": "1"})
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("pytest"))


@unittest.skipUnless(BASH, "bash is not installed")
class NewmanWrapper(Sandbox):
    COPY = Sandbox.COPY + ("ci-newman.sh",)

    def setUp(self):
        super().setUp()
        self.add_file("scripts/ai-mock.sh", "exit 0\n")
        self.stub("docker", 'case "$*" in *app.seed*) exit "${STUB_SEED_CODE:-0}";; esac\nexit 0\n')
        self.stub("npx", 'printf "%s" "${STUB_OUT:-}"\nexit "${STUB_CODE:-0}"\n')
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "stubs")

    def run_newman(self, table, code, env=None):
        e = {"SEED_USER_PASSWORD": "pw-for-the-test", "NEWMAN_RUNNER": "host", "STUB_OUT": table, "STUB_CODE": str(code)}
        e.update(env or {})
        return self.bash("ci-newman.sh", env=e)

    def test_control_a_clean_run_writes_a_marker_that_says_the_reseed_ran(self):
        rc, out = self.run_newman(NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0), 0)
        self.assertEqual(rc, 0, out)
        self.assertIn("reseed=ran", self.marker_path("newman").read_text())

    def test_a_failing_assertion_exits_non_zero_and_leaves_no_marker(self):
        self.plant_marker("newman")
        rc, _ = self.run_newman(NEWMAN_TABLE.format(r=5, rf=0, a=9, af=2), 1)
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("newman"))

    def test_a_swallowed_exit_code_with_failed_assertions_leaves_no_marker(self):
        self.plant_marker("newman")
        self.run_newman(NEWMAN_TABLE.format(r=5, rf=1, a=9, af=2), 0)
        self.assertFalse(self.has_marker("newman"))

    def test_an_empty_run_leaves_no_marker(self):
        self.plant_marker("newman")
        self.run_newman("", 0)
        self.assertFalse(self.has_marker("newman"))
        self.run_newman(NEWMAN_TABLE.format(r=0, rf=0, a=0, af=0), 0)
        self.assertFalse(self.has_marker("newman"))

    def test_a_failed_reseed_stops_the_run_before_newman_and_writes_no_marker(self):
        rc, out = self.run_newman(NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0), 0, env={"STUB_SEED_CODE": "1"})
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("newman"))
        self.assertNotIn("requests", out)

    def test_a_missing_password_refuses_to_run(self):
        rc, out = self.run_newman(NEWMAN_TABLE.format(r=5, rf=0, a=9, af=0), 0, env={"SEED_USER_PASSWORD": ""})
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("newman"))
        self.assertIn("SEED_USER_PASSWORD is missing", out)


@unittest.skipUnless(BASH and NODE, "bash and node are needed")
class FlowsWrapper(Sandbox):
    COPY = Sandbox.COPY + ("ci-flows.sh",)

    def setUp(self):
        super().setUp()
        self.add_file("e2e/scripts/ok-flow.mjs", "console.log('flow ok');\n")
        self.add_file("e2e/scripts/bad-flow.mjs", "console.log('flow broke');\nprocess.exitCode = 1;\n")
        self.add_file("e2e/scripts/throws-flow.mjs", "throw new Error('boom');\n")
        # the axe script of the gate: variants chosen by an argument file so one wrapper run covers each
        self.add_file("e2e/scripts/check-app-axe.mjs", "import { readFileSync } from 'node:fs';\nconst v = readFileSync('../.gate/axe-variant.txt', 'utf8').trim();\n"
                      "if (v === 'pass') console.log('PASS: no axe violations (WCAG) in 4 scans: x');\n"
                      "if (v === 'zero') console.log('PASS: no axe violations (WCAG) in 0 scans: x');\n"
                      "if (v === 'fail') console.log('FAIL: 2 violation(s) in 4 scans');\n"
                      "if (v === 'pass-but-exit1') { console.log('PASS: no axe violations (WCAG) in 4 scans: x'); process.exitCode = 1; }\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "flows")

    def flows(self, *names):
        return self.bash("ci-flows.sh", *names, env={"FLOWS_AI_MOCK": "caller"})

    def axe_variant(self, v):
        (self.repo / ".gate").mkdir(exist_ok=True)
        (self.repo / ".gate" / "axe-variant.txt").write_text(v)

    def test_control_passing_flows_write_the_marker_with_their_names(self):
        rc, out = self.flows("ok-flow")
        self.assertEqual(rc, 0, out)
        self.assertIn("scope=ok-flow", self.marker_path("flows").read_text())

    def test_a_failing_flow_exits_non_zero_and_removes_the_marker(self):
        self.plant_marker("flows")
        rc, out = self.flows("bad-flow")
        self.assertEqual(rc, 1, out)
        self.assertFalse(self.has_marker("flows"))
        self.assertIn("FAILED: bad-flow", out)

    def test_a_flow_that_throws_or_does_not_exist_is_a_failure(self):
        for name in ("throws-flow", "no-such-flow"):
            with self.subTest(flow=name):
                self.plant_marker("flows")
                rc, _ = self.flows(name)
                self.assertNotEqual(rc, 0)
                self.assertFalse(self.has_marker("flows"))

    def test_one_failing_flow_among_passing_ones_fails_the_run_and_counts_it(self):
        self.plant_marker("flows")
        rc, out = self.flows("ok-flow", "bad-flow", "ok-flow")
        self.assertEqual(rc, 1, out)
        self.assertFalse(self.has_marker("flows"))
        rc, _ = self.flows("bad-flow", "throws-flow")
        self.assertEqual(rc, 2)

    def test_an_empty_run_writes_no_marker(self):
        rc, _ = self.flows()
        self.assertEqual(rc, 0)
        self.assertFalse(self.has_marker("flows"))

    def test_control_the_axe_script_passing_writes_the_axe_marker(self):
        self.axe_variant("pass")
        rc, out = self.flows("check-app-axe")
        self.assertEqual(rc, 0, out)
        self.assertIn("count=4", self.marker_path("axe").read_text())

    def test_axe_with_violations_a_zero_scan_pass_or_pass_with_exit_one_writes_no_axe_marker(self):
        for variant in ("fail", "zero", "pass-but-exit1", "silent"):
            with self.subTest(variant=variant):
                self.plant_marker("axe")
                self.axe_variant(variant)
                self.flows("check-app-axe")
                self.assertFalse(self.has_marker("axe"), variant)


@unittest.skipUnless(BASH and NODE, "bash and node are needed")
class StaleBrowserDependencies(Sandbox):
    """D-149: local axe-core 4.11 passed what CI (4.14, installed from the lock file) failed. A browser check may not count then."""

    COPY = Sandbox.COPY + ("ci-flows.sh", "check-e2e-deps.mjs")
    BROWSER = ("axe", "layout", "flows")

    def setUp(self):
        super().setUp()
        self.add_file(".gitignore", ".gate/\ne2e/node_modules/\n")
        self.add_file("e2e/package.json", '{"dependencies": {"axe-core": "4.14.1"}}\n')
        self.add_file("e2e/package-lock.json", '{"packages": {"": {}, "node_modules/axe-core": {"version": "4.14.1"},'
                      ' "node_modules/fsevents": {"version": "1.0.0", "optional": true}}}\n')
        self.add_file("e2e/scripts/ok-flow.mjs", "console.log('flow ok');\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "e2e")

    def install(self, version):
        self.add_file("e2e/node_modules/axe-core/package.json", '{"version": "%s"}\n' % version)

    def test_control_matching_packages_record_every_browser_check(self):
        self.install("4.14.1")
        for check in self.BROWSER:
            with self.subTest(check=check):
                self.plant_marker(check)

    def test_an_older_or_missing_package_records_no_browser_check(self):
        for version in ("4.11.4", None):
            if version:
                self.install(version)
            else:
                (self.repo / "e2e" / "node_modules" / "axe-core" / "package.json").unlink()
            for check in self.BROWSER:
                with self.subTest(check=check, installed=version):
                    self.marker_path(check).parent.mkdir(parents=True, exist_ok=True)
                    self.marker_path(check).write_text("an earlier marker\n")
                    _, out = self.bash("gate-marker.sh", "write", check, "9", "x")
                    self.assertFalse(self.has_marker(check), out)

    def test_the_flows_runner_refuses_to_run_and_exits_non_zero(self):
        self.install("4.11.4")
        rc, out = self.bash("ci-flows.sh", "ok-flow", env={"FLOWS_AI_MOCK": "caller"})
        self.assertNotEqual(rc, 0, out)
        self.assertNotIn("flow ok", out)
        self.assertFalse(self.has_marker("flows"))


@unittest.skipUnless(BASH, "bash is not installed")
class ConventionsWrapper(Sandbox):
    COPY = Sandbox.COPY + ("conventions.sh",)

    def setUp(self):
        super().setUp()
        # the unittest line first: its argument also contains "check_conventions.py"
        self.stub("docker", 'case "$*" in\n *unittest*) exit "${STUB_TESTS_CODE:-0}";;\n'
                  ' */tmp/qp/scripts/check_conventions.py*) printf "%s\\n" "${STUB_GUARD_OUT:-}"; exit "${STUB_GUARD_CODE:-0}";;\nesac\nexit 0\n')

    def run_conventions(self, guard_out, guard_code=0, tests_code=0):
        return self.bash("conventions.sh", env={"STUB_GUARD_OUT": guard_out, "STUB_GUARD_CODE": str(guard_code), "STUB_TESTS_CODE": str(tests_code)})

    def test_control_guard_and_tests_passing_write_the_marker(self):
        rc, out = self.run_conventions(GOOD_OUT["conventions"])
        self.assertEqual(rc, 0, out)
        self.assertIn("count=3", self.marker_path("conventions").read_text())

    def test_a_failing_guard_exits_non_zero_and_leaves_no_marker(self):
        self.plant_marker("conventions")
        rc, _ = self.run_conventions("checked 3, skipped 1\nFAIL: 1 endpoint breaks a convention\n", guard_code=1)
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("conventions"))

    def test_a_guard_that_passes_while_its_tests_fail_leaves_no_marker(self):
        self.plant_marker("conventions")
        rc, _ = self.run_conventions(GOOD_OUT["conventions"], tests_code=1)
        self.assertNotEqual(rc, 0)
        self.assertFalse(self.has_marker("conventions"))

    def test_a_pass_with_nothing_checked_or_no_pass_line_leaves_no_marker(self):
        for text in ("checked 0, skipped 4 of 4\nPASS: every built v2 endpoint\n", "checked 3, skipped 1\n", ""):
            with self.subTest(text=text):
                self.plant_marker("conventions")
                self.run_conventions(text)
                self.assertFalse(self.has_marker("conventions"))


@unittest.skipUnless(BASH, "bash is not installed")
class FrontendGateWrapper(Sandbox):
    COPY = Sandbox.COPY + ("frontend-gate.sh",)

    def setUp(self):
        super().setUp()
        self.add_file("scripts/ci-frontend-prechecks.sh", 'echo "== stub prechecks"\nexit "${STUB_PRE:-0}"\n')
        self.stub("docker", 'case "$*" in\n'
                  ' *"npm run lint"*) [ "${STUB_LINT:-0}" = 0 ] && [ "${STUB_TYPECHECK:-0}" = 0 ] || exit 1; exit 0;;\n'
                  ' *"npm run build"*) exit "${STUB_BUILD:-0}";;\nesac\nexit 0\n')
        self.stub("curl", 'printf 200\nexit 0\n')

    def gate(self, **env):
        return self.bash("frontend-gate.sh", env={k: str(v) for k, v in env.items()}, timeout=180)

    def test_control_everything_passing_writes_the_marker(self):
        rc, out = self.gate()
        self.assertEqual(rc, 0, out)
        self.assertTrue(self.has_marker("frontend"))

    def test_each_failing_part_exits_non_zero_and_removes_the_marker(self):
        for part in ("STUB_PRE", "STUB_LINT", "STUB_TYPECHECK", "STUB_BUILD"):
            with self.subTest(part=part):
                self.plant_marker("frontend")
                rc, out = self.gate(**{part: 1})
                self.assertNotEqual(rc, 0, out)
                self.assertFalse(self.has_marker("frontend"), part)


@unittest.skipUnless(BASH, "bash is not installed")
class FrontendPrechecks(unittest.TestCase):
    """scripts/ci-frontend-prechecks.sh (the CI frontend job and the local frontend gate): one step failing at a time must fail the script."""

    STEPS = (
        "build_globals_css.py --check",
        "build_tokens_css.py --check",
        "check_no_hex.py",
        "check_ai_gradient.py",
        "check_contrast_v2.py --no-report",
        "check_contrast_v2.py --app",
        "unittest discover",
    )

    def setUp(self):
        import tempfile
        self.tmp = Path(tempfile.mkdtemp(prefix="neg-pre-"))

    def tearDown(self):
        import shutil
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_prechecks(self, stub_body):
        import os
        import subprocess
        stub = self.tmp / "py"
        stub.write_bytes(("#!/usr/bin/env bash\n" + stub_body).encode("utf-8"))
        stub.chmod(0o755)
        e = dict(os.environ)
        e["PYTHON"] = str(stub).replace("\\", "/")
        r = subprocess.run([BASH, "scripts/ci-frontend-prechecks.sh"], cwd=ROOT, capture_output=True, text=True, env=e, timeout=120)
        return r.returncode, r.stdout + r.stderr

    def test_control_every_step_passing_exits_zero(self):
        rc, out = self.run_prechecks("exit 0\n")
        self.assertEqual(rc, 0, out)

    def test_each_step_failing_alone_fails_the_script_and_names_it(self):
        for step in self.STEPS:
            with self.subTest(step=step):
                rc, out = self.run_prechecks(f'case "$*" in *"{step}"*) exit 1;; esac\nexit 0\n')
                self.assertEqual(rc, 1, out)
                self.assertIn("FAILED:", out)

    def test_a_planted_bad_hex_fails_the_real_hex_lint_through_the_wrapper(self):
        import sys as _sys
        bad = self.tmp / "src"
        bad.mkdir()
        (bad / "tokens.css").write_text(":root { --brand: #4F46E5; }\n")
        (bad / "bad.tsx").write_text('const c = "#0c6b67";\n')
        py = _sys.executable.replace("\\", "/")
        body = (f'case "$*" in *check_no_hex.py*) exec "{py}" "$@" --root "{str(bad).replace(chr(92), "/")}";; esac\nexit 0\n')
        rc, out = self.run_prechecks(body)
        self.assertEqual(rc, 1, out)
        self.assertIn("FAILED:", out)
        self.assertIn("bad.tsx", out)


class NoUnconditionalExitZero(unittest.TestCase):
    """The layout check once got an unconditional process.exit(0) before its result was evaluated, which would have turned every failure
    into a pass (added and reverted: 3710b46). No gate check script may exit 0 without looking at its result."""

    E2E = ROOT / "e2e" / "scripts"
    # the node scripts whose exit code is a gate result (flows, layout, axe) and the fixture runner of the negative tests
    NODE_CHECKS = sorted([p for p in E2E.glob("check-*.mjs")] + [E2E / "smoke-login.mjs"])
    SHELL_CHECKS = ["ci-pytest.sh", "ci-newman.sh", "ci-flows.sh", "conventions.sh", "frontend-gate.sh", "ci-frontend-prechecks.sh"]

    def code_lines(self, path):
        for i, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            s = line.strip()
            if s.startswith("//") or s.startswith("#"):
                continue
            yield i, s

    def test_no_node_gate_check_calls_process_exit_zero(self):
        self.assertGreater(len(self.NODE_CHECKS), 20)
        for path in self.NODE_CHECKS:
            for i, s in self.code_lines(path):
                self.assertIsNone(re.search(r"process\.exit\(\s*0?\s*\)", s), f"{path.name}:{i} exits 0 unconditionally: {s}")

    def test_the_layout_check_decides_its_exit_from_its_problems(self):
        text = (self.E2E / "check-app-layout.mjs").read_text(encoding="utf-8")
        fail = text.index("if (problems.size) {")
        self.assertLess(fail, text.index("PASS: nothing outside the screen"), "the PASS line must come after the failure branch")
        self.assertIn("process.exit(1)", text[fail:fail + 400])
        # the last process.exit( call of the file is the failure branch: nothing after the PASS line exits 0
        self.assertEqual(text.rfind("process.exit("), text.rfind("process.exit(1)"))

    def test_the_axe_check_exits_from_its_violation_count(self):
        text = (self.E2E / "check-app-axe.mjs").read_text(encoding="utf-8")
        self.assertIn("process.exit(violations ? 1 : 0)", text)
        self.assertEqual(text.rstrip().splitlines()[-1].strip(), "process.exit(violations ? 1 : 0);")

    def test_no_shell_gate_wrapper_exits_zero_unconditionally(self):
        for name in self.SHELL_CHECKS:
            for i, s in self.code_lines(SCRIPTS / name):
                self.assertIsNone(re.match(r"^exit 0\b", s), f"{name}:{i} has a bare 'exit 0': {s}")
                self.assertIsNone(re.search(r"(&&|\|\||;)\s*exit 0\b", s), f"{name}:{i} exits 0 unconditionally: {s}")

    def test_the_guard_itself_catches_a_planted_exit_zero(self):
        # the scan must really detect the pattern, or it proves nothing
        self.assertIsNotNone(re.search(r"process\.exit\(\s*0?\s*\)", "  process.exit(0);"))
        self.assertIsNotNone(re.search(r"process\.exit\(\s*0?\s*\)", "process.exit();"))
        self.assertIsNone(re.search(r"process\.exit\(\s*0?\s*\)", "process.exit(violations ? 1 : 0);"))
        self.assertIsNotNone(re.match(r"^exit 0\b", "exit 0"))
        self.assertIsNotNone(re.search(r"(&&|\|\||;)\s*exit 0\b", "cmd || exit 0"))


if __name__ == "__main__":
    unittest.main()
