"""Unit tests for the design scripts of I-27 (REQ-064, REQ-070): run with `python -m unittest discover scripts/tests`.

* the contrast script passes on the shipped tokens (indigo, teal, coral in light and dark: 208 pairs each) and fails on a deliberately bad pair
* the hex lint passes on the product source and fails on a planted hex
* the generated token file and the generated globals.css match their sources (the CI drift checks)
"""

import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent
ROOT = SCRIPTS.parent


def run(script: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, str(SCRIPTS / script), *args], capture_output=True, text=True, cwd=ROOT, check=False)


class ContrastScript(unittest.TestCase):
    def test_shipped_tokens_pass_in_every_theme_and_mode(self) -> None:
        r = run("check_contrast_v2.py", "--no-report")
        self.assertEqual(r.returncode, 0, r.stdout)
        sets = [line for line in r.stdout.splitlines() if "pairs pass" in line]
        self.assertEqual(len(sets), 6)  # 3 themes x 2 modes
        # the number checked must equal the number defined in the pair list (so a pair silently dropped or never expanded is caught),
        # never fall below 239 (the count since the Stage 8 s8- pairs; raise this floor when pairs are added) and every pair passes
        data = json.loads((ROOT / "design" / "v2" / "contrast-pairs.json").read_text(encoding="utf-8"))
        surfaces = data["surfaces"]

        def width(spec: object) -> int:
            # the same expansion as check_contrast_v2.expand: "$surfaces" is every surface, a list is its tokens, one token is one
            return len(surfaces) if spec == "$surfaces" else len(spec) if isinstance(spec, list) else 1

        defined = sum(width(p["fg"]) * width(p["bg"]) for p in data["pairs"])
        self.assertGreaterEqual(defined, 239, "the pair list shrank")
        for line in sets:
            m = re.search(r"(\d+)/(\d+) pairs pass", line)
            self.assertIsNotNone(m, line)
            assert m is not None
            passed, checked = int(m.group(1)), int(m.group(2))
            self.assertEqual(checked, defined, f"checked {checked} but the pair list defines {defined}: {line}")
            self.assertEqual(passed, checked, line)

    def test_app_tokens_pass(self) -> None:
        r = run("check_contrast_v2.py", "--app", "--no-report")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_the_generated_token_file_is_the_one_that_was_checked(self) -> None:
        self.assertEqual(run("build_tokens_css.py", "--check").returncode, 0)

    def test_a_bad_pair_fails(self) -> None:
        css = (ROOT / "design" / "v2" / "src" / "tokens.css").read_text(encoding="utf-8")
        bad = css.replace("--text-3: #566073;", "--text-3: #B0B7C3;", 1)  # light grey muted text on white: far below 4.5 to 1
        self.assertNotEqual(bad, css)
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "tokens.css"
            f.write_text(bad, encoding="utf-8")
            r = run("check_contrast_v2.py", "--tokens", str(f), "--no-report")
        self.assertEqual(r.returncode, 1)
        self.assertIn("CONTRAST FAILED", r.stdout)
        self.assertIn("muted-on-surface", r.stdout)

    def test_a_bad_pair_in_a_pairs_file_fails(self) -> None:
        pairs = {"surfaces": ["--page"], "pairs": [{"id": "bad", "label": "x", "fg": ["--border"], "bg": ["--card"], "min": 4.5}]}
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / "pairs.json"
            f.write_text(json.dumps(pairs), encoding="utf-8")
            r = run("check_contrast_v2.py", "--pairs", str(f), "--no-report")
        self.assertEqual(r.returncode, 1)


class HexLint(unittest.TestCase):
    def test_product_source_has_no_hex_outside_the_token_file(self) -> None:
        r = run("check_no_hex.py")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_a_planted_hex_fails_and_the_token_file_is_exempt(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "tokens.css").write_text(":root { --brand: #4F46E5; }\n", encoding="utf-8")
            (root / "ok.tsx").write_text('const a = "var(--brand)"; const link = "#main"; const e = "&#123;";\n', encoding="utf-8")
            self.assertEqual(run("check_no_hex.py", "--root", tmp).returncode, 0)
            (root / "bad.tsx").write_text('const c = "#0c6b67";\n', encoding="utf-8")
            r = run("check_no_hex.py", "--root", tmp)
            self.assertEqual(r.returncode, 1)
            self.assertIn("bad.tsx:1", r.stdout)
            (root / "bad.tsx").write_text("a { color: #FFF; }\n", encoding="utf-8")  # short form in a stylesheet
            self.assertEqual(run("check_no_hex.py", "--root", tmp).returncode, 1)


class Generators(unittest.TestCase):
    def test_globals_css_matches_the_prototype(self) -> None:
        self.assertEqual(run("build_globals_css.py", "--check").returncode, 0)


if __name__ == "__main__":
    unittest.main()
