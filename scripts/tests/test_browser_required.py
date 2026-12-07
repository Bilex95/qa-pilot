"""With QAP_REQUIRE_BROWSER_TESTS=1 (CI), a browser negative test with a missing prerequisite FAILS; without it, it skips.

test_negative_browser.py reads the variable at import time, so each case imports it in a fresh interpreter, takes a prerequisite away
and runs one of its tests.
"""
import os
import subprocess
import sys
import unittest
from pathlib import Path

from negative_support import BASH

TESTS = Path(__file__).resolve().parent
PROGRAM = """
import sys, unittest
import test_negative_browser as t
{broken}
result = unittest.TestResult()
t.BrowserFixtures("test_layout_control_a_clean_page_passes_and_writes_a_marker").run(result)
print(len(result.failures), len(result.errors), len(result.skipped))
"""
NO_NODE = "t.NODE = None"
NO_CHROMIUM = "t._probe = lambda: None\nt.BrowserFixtures.fixture = lambda self, *a, **k: (1, \"browserType.launch: Executable doesn't exist\")"


@unittest.skipUnless(BASH, "bash is not installed")
class RequiredBrowserTests(unittest.TestCase):
    def outcome(self, broken, required):
        env = dict(os.environ)
        env.pop("QAP_REQUIRE_BROWSER_TESTS", None)
        if required:
            env["QAP_REQUIRE_BROWSER_TESTS"] = "1"
        r = subprocess.run([sys.executable, "-c", PROGRAM.replace("{broken}", broken)], cwd=TESTS, env=env, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.split()

    def test_required_and_missing_prerequisite_fails(self):
        for broken in (NO_NODE, NO_CHROMIUM):
            self.assertEqual(self.outcome(broken, required=True), ["1", "0", "0"], broken)

    def test_not_required_and_missing_prerequisite_skips(self):
        for broken in (NO_NODE, NO_CHROMIUM):
            self.assertEqual(self.outcome(broken, required=False), ["0", "0", "1"], broken)


if __name__ == "__main__":
    unittest.main()
