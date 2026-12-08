"""A browser check that looked at nothing must fail (BL-086 gate fix): non zero exit, no PASS line, no gate marker.

The layout check once printed "Checked 0 states" and then PASS for an unquoted `390,1440`. Runs in the CI frontend job, where
QAP_REQUIRE_BROWSER_TESTS=1 makes a missing node or Playwright a failure instead of a skip.
"""
import os
import subprocess
import unittest

from negative_support import BASH, NODE, ROOT, SCRIPTS, Sandbox

E2E = ROOT / "e2e"
REQUIRED = os.environ.get("QAP_REQUIRE_BROWSER_TESTS") == "1"
GUARDED = {
    "check-app-layout.mjs": "screens", "check-app-axe.mjs": "scans", "check-prototype-v2.mjs": "pages",
    "check-keyboard-v2.mjs": "walks + overlays", "check-reduced-motion-v2.mjs": "pages", "audit-empty-states-v2.mjs": "pages",
    "check-mermaid.mjs": "blocks.length",
}


class ZeroChecked(Sandbox):
    def need_node(self, playwright=False):
        reason = None if NODE else "node is not installed"
        if not reason and playwright and not (E2E / "node_modules" / "playwright").exists():
            reason = "e2e/node_modules/playwright is not installed"
        if reason:
            if REQUIRED:
                self.fail(reason)
            self.skipTest(reason)

    def node(self, *args):
        env = dict(os.environ, SEED_USER_PASSWORD="not-a-real-password")
        r = subprocess.run([NODE, *args], cwd=E2E, capture_output=True, text=True, env=env, timeout=120)
        return r.returncode, r.stdout + r.stderr

    def test_layout_refuses_widths_that_match_nothing_or_only_half(self):
        self.need_node(playwright=True)
        for args in (["--only", "390 1440"], ["--only", "391"], ["--only", "390,9999"], ["--only", "390", "1440"], ["--only"]):
            with self.subTest(args=args):
                code, out = self.node("scripts/check-app-layout.mjs", *args)
                self.assertNotEqual(code, 0, out)
                self.assertIn("FAIL:", out)
                self.assertNotIn("PASS:", out)

    def test_zero_checked_items_end_in_fail_without_a_pass_line(self):
        self.need_node()
        lib = (E2E / "scripts" / "lib" / "require-checked.mjs").as_uri()
        script = f"import {{ requireChecked }} from '{lib}'; requireChecked(Number(process.argv[1]), 'states'); console.log('PASS: ok');"
        code, out = self.node("--input-type=module", "-e", script, "0")
        self.assertEqual(code, 1, out)
        self.assertNotIn("PASS:", out)
        code, out = self.node("--input-type=module", "-e", script, "3")
        self.assertEqual(code, 0, out)
        self.assertIn("PASS:", out)

    def test_every_counting_check_calls_the_guard_before_it_can_pass(self):
        for name, count in GUARDED.items():
            with self.subTest(script=name):
                text = (E2E / "scripts" / name).read_text(encoding="utf-8")
                self.assertIn(f"requireChecked({count},", text)

    @unittest.skipUnless(BASH, "bash is not installed")
    def test_a_zero_state_layout_output_writes_no_marker(self):
        self.plant_marker("layout")
        self.add_file(".gate/out.txt", "Checked 0 screen and popup states at \nPASS: nothing outside the screen\n")
        self.bash("gate-marker.sh", "from-file", "layout", "0", ".gate/out.txt")
        self.assertFalse(self.has_marker("layout"))


if __name__ == "__main__":
    unittest.main()
