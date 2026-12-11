"""Negative tests for the two browser checks, layout and axe, on static fixture pages (owner request).

e2e/scripts/check-fixture.mjs runs the REAL layout audit (e2e/scripts/lib/layout-audit.mjs, the same function check-app-layout.mjs runs in
every page) or the REAL axe rule set (lib/axe-scan.mjs, the same call check-app-axe.mjs makes) on one HTML file and ends the way the gate
checks do: FAIL line and exit 1, or PASS line with a count and exit 0. Each bad fixture must exit 1; its output piped into gate-marker.sh
must leave no marker; the clean fixture must pass (so the detector is not simply always failing).

  layout   clipped label, text under 12px, horizontal overflow, a tap target under 44px on a phone width
  axe      a low contrast text pair

Needs node, the e2e Playwright install and a Chromium. Where they are missing the tests skip, unless QAP_REQUIRE_BROWSER_TESTS=1, which CI
sets after installing them: there a missing browser is a failure, never a silent pass.
"""
import os
import subprocess
import unittest
from pathlib import Path

from negative_support import BASH, NODE, ROOT, Sandbox

E2E = ROOT / "e2e"
REQUIRED = os.environ.get("QAP_REQUIRE_BROWSER_TESTS") == "1"

PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fixture</title>' \
       '<style>body{margin:0;font:16px/1.4 Arial,sans-serif;color:#111;background:#fff}{css}</style></head><body><main><h1>Fixture page</h1>{body}</main></body></html>'

TABLE_CSS = ".table-wrap{overflow-x:auto}table{border-collapse:collapse}td{padding:4px 8px}"
LONG_NAME = "Maximiliana" + "Featherstonehaugh" * 12  # one unbroken word, wider than a phone and than a 1280 px screen

FIXTURES = {
    "clean": ("", '<p>Plain readable text.</p><button style="min-width:48px;min-height:48px">Go</button>'),
    "clipped-label": (".lab{width:40px;overflow:hidden;white-space:nowrap}", '<div class="lab">A label far too long for its box</div>'),
    "tiny-text": (".tiny{font-size:10px}", '<p class="tiny">Text under twelve pixels</p>'),
    "overflow": (".wide{width:1200px;height:20px;background:#ccc}", '<div class="wide">A block wider than the phone</div>'),
    "small-tap-target": ("button{height:20px;min-width:48px}", "<button>Go</button>"),
    # BL-085, D-155: the general sideways scroll box check
    "long-name-table": (TABLE_CSS, f'<div class="table-wrap"><table><tr><td>{LONG_NAME}</td><td>Open</td></tr></table></div>'),
    "wrapping-table": (TABLE_CSS + "td{overflow-wrap:anywhere}", f'<div class="table-wrap"><table><tr><td>{LONG_NAME}</td><td>Open</td></tr></table></div>'),
    "tab-strip-by-design": (TABLE_CSS, f'<div class="tabs" style="overflow-x:auto"><div style="width:900px;height:30px">A tab strip that scrolls</div></div>'
                            f'<div class="table-wrap"><table><tr><td>Short</td><td>Open</td></tr></table></div>'),
    "low-contrast": ("p{color:#bbbbbb;background:#ffffff}", "<p>Light grey text on white, far below 4.5 to 1</p>"),
}
LAYOUT_EXPECT = {
    "clipped-label": "text clipped",
    "tiny-text": "text smaller than 12px",
    "overflow": "page scrolls sideways",
    "small-tap-target": "tap target",
}


def _probe():
    """None when the browser checks can run here, else the reason."""
    if not NODE:
        return "node is not installed"
    if not (E2E / "node_modules" / "playwright").exists():
        return "e2e/node_modules/playwright is not installed (cd e2e && npm ci)"
    return None


@unittest.skipUnless(BASH, "bash is not installed")
class BrowserFixtures(Sandbox):
    def setUp(self):
        super().setUp()
        reason = _probe()
        if reason:
            if REQUIRED:
                self.fail(f"browser negative tests are required here and cannot run: {reason}")
            self.skipTest(reason)
        for name, (css, body) in FIXTURES.items():
            self.add_file(f"fixtures/{name}.html", PAGE.replace("{css}", css).replace("{body}", body))

    def fixture(self, kind, name, width=None, extra=()):
        args = [NODE, str(E2E / "scripts" / "check-fixture.mjs"), kind, str(self.repo / "fixtures" / f"{name}.html"), *extra]
        if width:
            args += ["--width", str(width)]
        r = subprocess.run(args, cwd=E2E, capture_output=True, text=True, timeout=120)
        return r.returncode, r.stdout + r.stderr

    def marker_after(self, check, code, out):
        (self.repo / ".gate").mkdir(exist_ok=True)
        (self.repo / ".gate" / "out.txt").write_bytes(out.encode("utf-8"))
        self.bash("gate-marker.sh", "from-file", check, str(code), ".gate/out.txt")
        return self.has_marker(check)

    def need_browser(self, code, out):
        if code not in (0, 1) or "browserType.launch" in out or "Executable doesn't exist" in out:
            if REQUIRED:
                self.fail(f"the browser could not run: {out[-400:]}")
            self.skipTest("Chromium could not start here")

    # layout
    def test_layout_control_a_clean_page_passes_and_writes_a_marker(self):
        code, out = self.fixture("layout", "clean")
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)
        self.assertTrue(self.marker_after("layout", code, out))

    def test_layout_fails_each_bad_fixture_and_writes_no_marker(self):
        for name, expect in LAYOUT_EXPECT.items():
            with self.subTest(fixture=name):
                code, out = self.fixture("layout", name, width=390)
                self.need_browser(code, out)
                self.assertEqual(code, 1, out)
                self.assertIn("FAIL:", out)
                self.assertIn(expect, out)
                self.assertNotIn("PASS:", out)
                self.plant_marker("layout")
                self.assertFalse(self.marker_after("layout", code, out), f"{name} left a layout marker")

    def test_layout_tap_targets_are_only_checked_on_touch_widths(self):
        code, out = self.fixture("layout", "small-tap-target", width=1440)
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)  # the same fixture that fails at 390 passes on a desktop width: the rule is the 44 px touch rule

    # layout, sideways scroll boxes (BL-085, D-155)
    def test_scroll_box_control_a_wrapping_table_passes_and_counts_the_box(self):
        code, out = self.fixture("layout", "wrapping-table", width=390, extra=["--need-scroll-boxes"])
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)
        self.assertIn("Scroll boxes: 1 measured", out)

    def test_a_table_stretched_by_a_long_unbroken_name_fails_at_phone_and_wide_widths(self):
        for width in (320, 390, 640, 1280):
            with self.subTest(width=width):
                code, out = self.fixture("layout", "long-name-table", width=width)
                self.need_browser(code, out)
                self.assertEqual(code, 1, out)
                self.assertIn("needs a sideways scroll", out)
                self.assertNotIn("PASS:", out)
                self.plant_marker("layout")
                self.assertFalse(self.marker_after("layout", code, out), "an overflowing table left a layout marker")

    def test_a_table_may_scroll_between_641_and_1279_px(self):
        code, out = self.fixture("layout", "long-name-table", width=800)
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)  # the design lets a table scroll there; the same fixture fails at 640 and 1280

    def test_a_scroller_by_design_is_left_out_and_named_boxes_still_count(self):
        code, out = self.fixture("layout", "tab-strip-by-design", width=390, extra=["--need-scroll-boxes"])
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)
        self.assertIn("Scroll boxes: 1 measured, 1 left out", out)

    def test_a_page_with_no_scroll_box_fails_when_one_was_required(self):
        code, out = self.fixture("layout", "clean", width=390, extra=["--need-scroll-boxes"])
        self.need_browser(code, out)
        self.assertEqual(code, 1, out)
        self.assertIn("checked 0 sideways scroll boxes", out)
        self.assertNotIn("PASS:", out)

    # axe
    def test_axe_control_a_clean_page_passes_and_writes_a_marker(self):
        code, out = self.fixture("axe", "clean")
        self.need_browser(code, out)
        self.assertEqual(code, 0, out)
        self.assertTrue(self.marker_after("axe", code, out))

    def test_axe_fails_a_low_contrast_pair_and_writes_no_marker(self):
        code, out = self.fixture("axe", "low-contrast")
        self.need_browser(code, out)
        self.assertEqual(code, 1, out)
        self.assertIn("color-contrast", out)
        self.plant_marker("axe")
        self.assertFalse(self.marker_after("axe", code, out))


if __name__ == "__main__":
    unittest.main()
