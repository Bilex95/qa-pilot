"""Tests for the gate markers and the guard that safe-push.sh uses (D-141): scripts/gate-marker.sh, gate-guard.sh, gate-report.sh.

Each test builds a throwaway git repository, copies the three scripts into it and runs them with bash, so the real logic is what is tested.
"""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
ALL = ["pytest", "newman", "frontend", "layout", "axe", "flows", "conventions"]
FULL_LAYOUT = "widths=390,1280,1440"


def find_bash():
    for c in (r"C:\Program Files\Git\bin\bash.exe", r"C:\Program Files (x86)\Git\bin\bash.exe"):
        if os.path.exists(c):
            return c
    return shutil.which("bash")


BASH = find_bash()


@unittest.skipUnless(BASH, "bash is not installed")
class GateGuardTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="gate-guard-")
        self.repo = Path(self.tmp)
        (self.repo / "scripts").mkdir()
        for name in ("gate-marker.sh", "gate-guard.sh", "gate-report.sh"):
            data = (SCRIPTS / name).read_bytes().replace(b"\r\n", b"\n")
            (self.repo / "scripts" / name).write_bytes(data)
        self.git("init", "-q")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "t")
        self.git("config", "core.autocrlf", "false")
        (self.repo / ".gitignore").write_text(".gate/\n")
        self.commit_file("README.md", "hello\n", "init")
        self.base = self.git("rev-parse", "HEAD").strip()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.repo, capture_output=True, text=True, check=True).stdout

    def commit_file(self, path, text, message):
        p = self.repo / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)

    def run_script(self, *args):
        r = subprocess.run([BASH, *args], cwd=self.repo, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def marker(self, *args):
        return self.run_script("scripts/gate-marker.sh", *args)

    def check(self, base=None):
        return self.run_script("scripts/gate-guard.sh", "check", *([base] if base else []))

    def write_all(self, layout=FULL_LAYOUT, flows="smoke-login"):
        for c in ALL:
            scope = {"layout": layout, "flows": flows}.get(c, "")
            if c == "newman":
                self.write_newman(reseed=True)
                continue
            self.marker("write", c, "5", scope)

    def write_newman(self, reseed=True, failed=0):
        gate = self.repo / ".gate"
        gate.mkdir(exist_ok=True)
        head = "BASELINE RESEED: ran (app.seed --scenario baseline --reset --yes)\n" if reseed else ""
        (gate / "newman-t.txt").write_text(
            head + f"│                requests │                 5 │                0 │\n│              assertions │                 9 │                {failed} │\n", encoding="utf-8")
        return self.marker("from-file", "newman", "0", ".gate/newman-t.txt")

    def test_a_newman_marker_without_the_reseed_line_is_never_written(self):
        self.write_newman(reseed=False)
        self.assertFalse((self.repo / ".gate/markers/newman.marker").exists())

    def test_a_newman_marker_without_reseed_ran_is_refused_by_the_guard(self):
        self.write_all()
        marker = self.repo / ".gate/markers/newman.marker"
        marker.write_text("".join(l for l in marker.read_text().splitlines(True) if not l.startswith("reseed=")))
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertIn("newman: NO RESEED", out)
        code, out = self.run_script("scripts/gate-report.sh")
        self.assertRegex(out, r"newman\s+pass \(5\), NO RESEED")

    def test_the_report_shows_that_the_reseed_ran(self):
        self.write_all()
        code, out = self.run_script("scripts/gate-report.sh")
        self.assertRegex(out, r"newman\s+pass \(5\), reseed ran")
        self.assertIn("reseed=ran", (self.repo / ".gate/markers/newman.marker").read_text())

    def test_seed_script_passes_its_arguments_through_and_defaults_to_the_baseline(self):
        text = (SCRIPTS / "seed.ps1").read_text()
        self.assertIn("@SeedArgs", text)
        self.assertIn("'--scenario', 'baseline'", text)

    def test_ci_newman_prints_the_reseed_line_only_after_the_reseed_succeeded(self):
        text = (SCRIPTS / "ci-newman.sh").read_text()
        self.assertLess(text.index("app.seed --scenario baseline --reset --yes >"), text.index("BASELINE RESEED: ran"))

    def test_no_markers_lists_every_check_and_fails(self):
        code, out = self.check()
        self.assertEqual(code, 1)
        for c in ALL:
            self.assertIn(f"{c}: MISSING", out)

    def test_all_markers_clean_and_current_pass(self):
        self.write_all()
        code, out = self.check(self.base)
        self.assertEqual(code, 0, out)

    def test_one_missing_marker_fails_and_names_it(self):
        self.write_all()
        self.marker("clear", "axe")
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertIn("axe: MISSING", out)
        self.assertNotIn("pytest:", out)

    def test_marker_written_on_a_dirty_tree_never_counts(self):
        (self.repo / "scratch.txt").write_text("uncommitted\n")
        self.write_all()
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertEqual(out.count("NOT CLEAN"), len(ALL) + 1)  # every marker, and the tree itself

    def test_a_tree_dirtied_after_the_gates_ran_refuses_and_lists_the_paths(self):
        self.write_all()
        self.assertEqual(self.check(self.base)[0], 0)
        (self.repo / "README.md").write_text("edited after the gates\n")  # a tracked file
        (self.repo / "new-file.txt").write_text("untracked\n")
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertIn("working tree: NOT CLEAN", out)
        self.assertIn("README.md", out)
        self.assertIn("new-file.txt", out)
        self.assertNotIn("pytest:", out)  # the markers themselves were fine

    def test_gitignored_files_do_not_make_the_tree_dirty(self):
        self.write_all()
        (self.repo / ".gate" / "scratch.txt").write_text("gate output\n")
        self.assertEqual(self.check(self.base)[0], 0)

    def test_marker_of_an_older_commit_is_stale_after_a_code_change(self):
        self.write_all()
        self.commit_file("backend/app/x.py", "x = 1\n", "feat: code")
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertEqual(out.count("STALE"), len(ALL))

    def test_documentation_only_commits_keep_markers_valid(self):
        self.write_all()
        self.commit_file("docs/DECISIONS.md", "d\n", "docs: decision")
        self.commit_file("docs/reviews/STAGE_8_REVIEW.md", "r\n", "docs: review")
        self.commit_file("PROGRESS.md", "p\n", "docs: progress")
        self.commit_file("design/review-i35/after.png", "png\n", "docs: review pair")
        code, out = self.check(self.base)
        self.assertEqual(code, 0, out)

    def test_a_script_or_test_change_is_not_documentation(self):
        for path in ("scripts/run-flows.ps1", "e2e/scripts/check-app-layout.mjs", ".github/workflows/ci.yml", "docs/tool.py", "CLAUDE.md"):
            self.tearDown()
            self.setUp()
            self.write_all()
            self.commit_file("docs/DECISIONS.md", "d\n", "docs: decision")
            self.commit_file(path, "changed\n", "chore: not docs")
            code, out = self.check(self.base)
            self.assertEqual(code, 1, path)
            self.assertIn("STALE", out, path)

    def test_layout_must_cover_390_and_1440(self):
        self.write_all(layout="widths=390,1280")
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertIn("layout: SCOPE too small", out)

    def test_flows_must_cover_the_areas_the_push_changes(self):
        self.commit_file("frontend/src/modules/ai/components/a.tsx", "a\n", "feat(ai): ui")
        self.write_all(flows="smoke-login,check-signout")
        code, out = self.check(self.base)
        self.assertEqual(code, 1)
        self.assertIn("flows: SCOPE too small", out)
        self.assertIn("check-ai-flow", out)
        self.marker("write", "flows", "1", "check-ai-flow")  # adds up with the earlier clean run of the same commit
        code, out = self.check(self.base)
        self.assertEqual(code, 0, out)

    def test_flows_with_no_known_base_need_the_full_set(self):
        self.write_all(flows="smoke-login")
        code, out = self.check()
        self.assertEqual(code, 1)
        self.assertIn("flows: SCOPE too small", out)

    def test_a_failing_run_removes_the_old_marker(self):
        self.write_all()
        out_file = self.repo / ".gate" / "p.txt"
        out_file.write_text("1 failed, 5 passed in 2s\n")
        self.marker("from-file", "pytest", "0", ".gate/p.txt")
        self.assertFalse((self.repo / ".gate/markers/pytest.marker").exists())
        self.marker("write", "pytest", "5", "")
        self.marker("from-file", "pytest", "1", ".gate/p.txt")
        self.assertFalse((self.repo / ".gate/markers/pytest.marker").exists())

    def test_pass_counts_are_read_from_each_checks_own_output(self):
        gate = self.repo / ".gate"
        gate.mkdir(exist_ok=True)
        (gate / "p.txt").write_text("..\n2548 passed, 3 warnings in 400s\n")
        (gate / "n.txt").write_text("BASELINE RESEED: ran (x)\n│                requests │               778 │                0 │\n│              assertions │              1368 │                0 │\n", encoding="utf-8")
        (gate / "l.txt").write_text("Checked 565 screen and popup states at 390, 1280, 1440\nPASS: nothing outside the screen\n")
        (gate / "a.txt").write_text("PASS: no axe violations (WCAG) in 86 scans: every screen\n")
        (gate / "c.txt").write_text("checked 22, skipped 190 of 212 (checked: ...)\nPASS: every built v2 endpoint\n")
        for check, f, n in (("pytest", "p", "2548"), ("newman", "n", "778"), ("layout", "l", "565"), ("axe", "a", "86"), ("conventions", "c", "22")):
            code, out = self.marker("from-file", check, "0", f".gate/{f}.txt")
            self.assertEqual(code, 0, out)
            text = (self.repo / f".gate/markers/{check}.marker").read_text()
            self.assertIn(f"count={n}", text, check)
            self.assertIn(f"commit={self.git('rev-parse', 'HEAD').strip()}", text)
            self.assertIn("dirty=0", text)
        self.assertIn("widths=390,1280,1440", (self.repo / ".gate/markers/layout.marker").read_text())

    def test_newman_with_a_failed_assertion_writes_no_marker(self):
        gate = self.repo / ".gate"
        gate.mkdir(exist_ok=True)
        (gate / "n.txt").write_text("BASELINE RESEED: ran (x)\n│                requests │               778 │                0 │\n│              assertions │              1368 │                2 │\n", encoding="utf-8")
        self.marker("from-file", "newman", "0", ".gate/n.txt")
        self.assertFalse((self.repo / ".gate/markers/newman.marker").exists())

    def test_unknown_check_and_zero_count_are_refused(self):
        code, _ = self.marker("write", "lint", "5", "")
        self.assertEqual(code, 2)
        self.marker("write", "pytest", "5", "")
        self.marker("write", "pytest", "0", "")
        self.assertFalse((self.repo / ".gate/markers/pytest.marker").exists())

    def test_report_says_not_run_for_a_check_without_a_marker(self):
        self.marker("write", "pytest", "5", "")
        code, out = self.run_script("scripts/gate-report.sh")
        self.assertEqual(code, 0)
        self.assertRegex(out, r"pytest\s+pass \(5\)")
        self.assertRegex(out, r"newman\s+not run")

    def test_the_guard_has_no_bypass(self):
        text = (SCRIPTS / "gate-guard.sh").read_text() + (SCRIPTS / "safe-push.sh").read_text()
        for word in ("SKIP_GATE", "FORCE", "--no-gates", "--skip-gates", "BYPASS", "QAP_ALLOW"):
            self.assertNotIn(word, text)


if __name__ == "__main__":
    unittest.main()
