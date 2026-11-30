"""Tests for the I-28 rules: the AI gradient lint (REQ-067) and the severity and priority scale (REQ-068).

No browser and no backend: the gradient lint is run on the product and on planted files, and the severity scale is read from the
shipped source (the one list, the one component, the CSS and the contrast pairs for every theme and mode).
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
SRC = ROOT / "frontend" / "src"
LEVELS = ["critical", "high", "medium", "low"]
THEMES = ["indigo", "teal", "coral"]


def run(script: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, str(SCRIPTS / script), *args], capture_output=True, text=True, cwd=ROOT, check=False)


class AiGradientLint(unittest.TestCase):
    def test_product_source_uses_the_gradient_only_on_ai_surfaces(self) -> None:
        r = run("check_ai_gradient.py")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_the_top_bar_icon_really_uses_the_gradient(self) -> None:
        css = (SRC / "app" / "app.css").read_text(encoding="utf-8")
        self.assertRegex(css, r"\.ai-slot\s*\{[^}]*--ai-gradient-strong")

    def test_a_planted_gradient_in_a_non_ai_rule_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "tokens.css").write_text(":root { --ai-gradient: linear-gradient(red, blue); }\n", encoding="utf-8")
            (root / "ok.css").write_text(".ai-panel::before, .ai-btn { background: var(--ai-gradient); }\n", encoding="utf-8")
            self.assertEqual(run("check_ai_gradient.py", "--root", tmp).returncode, 0)
            (root / "bad.css").write_text(".btn.primary { background: var(--ai-gradient-strong); }\n", encoding="utf-8")
            r = run("check_ai_gradient.py", "--root", tmp)
            self.assertEqual(r.returncode, 1)
            self.assertIn("bad.css:1", r.stdout)

    def test_a_gradient_in_a_mixed_selector_list_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "bad.css").write_text("@media (min-width: 10px) {\n  .ai-text, .title { background: var(--ai-from); }\n}\n", encoding="utf-8")
            r = run("check_ai_gradient.py", "--root", tmp)
            self.assertEqual(r.returncode, 1)
            self.assertIn(".title", r.stdout)

    def test_a_planted_token_or_ai_class_in_a_non_ai_component_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "modules" / "ai").mkdir(parents=True)
            (root / "modules" / "ai" / "panel.tsx").write_text('const s = { background: "var(--ai-gradient)" };\n', encoding="utf-8")
            (root / "modules" / "bugs").mkdir()
            (root / "modules" / "bugs" / "ok.tsx").write_text('const k = ["ai-usage", "s-ai-h"]; const q = { queryKey: ["ai-usage"] };\n', encoding="utf-8")
            self.assertEqual(run("check_ai_gradient.py", "--root", tmp).returncode, 0)
            (root / "modules" / "bugs" / "bad.tsx").write_text('const s = { background: "var(--ai-from)" };\n', encoding="utf-8")
            self.assertEqual(run("check_ai_gradient.py", "--root", tmp).returncode, 1)
            (root / "modules" / "bugs" / "bad.tsx").write_text('export const X = () => <b className="btn ai-slot" />;\n', encoding="utf-8")
            self.assertEqual(run("check_ai_gradient.py", "--root", tmp).returncode, 1)


class SeverityScale(unittest.TestCase):
    def test_one_list_with_a_word_for_every_level(self) -> None:
        text = (SRC / "lib" / "severity.ts").read_text(encoding="utf-8")
        self.assertEqual(re.search(r"SEVERITY_LEVELS = \[(.*?)\]", text).group(1).replace('"', "").replace(" ", "").split(","), LEVELS)
        for level in LEVELS:
            self.assertRegex(text, rf'{level}: "{level.capitalize()}"')
        for code in ["p1", "p2", "p3", "p4"]:
            self.assertRegex(text, rf"{code}: \"\w+\"")

    def test_the_component_always_prints_the_word(self) -> None:
        text = (SRC / "components" / "severity-badge.tsx").read_text(encoding="utf-8")
        self.assertIn("SEVERITY_LABEL[level]", text)
        self.assertIn("PRIORITY_WORD[level]", text)
        self.assertIn("{code}", text)

    def test_every_screen_uses_the_one_component(self) -> None:
        offenders = []
        for path in SRC.rglob("*.tsx"):
            if path.name == "severity-badge.tsx":
                continue
            if re.search(r"""className=\{?[`"'][^`"']*\bsev-""", path.read_text(encoding="utf-8")):
                offenders.append(path.relative_to(SRC).as_posix())
        self.assertEqual(offenders, [], "a screen draws its own severity badge instead of SeverityBadge")

    def test_css_colours_every_level_and_priority(self) -> None:
        css = (SRC / "app" / "globals.css").read_text(encoding="utf-8") + (SRC / "app" / "app.css").read_text(encoding="utf-8")
        for level in LEVELS:
            self.assertRegex(css, rf"\.sev-{level}\s*\{{[^}}]*color: var\(--sev-{level}\)")
            self.assertRegex(css, rf"\.pri\.pri-{level}\s*\{{[^}}]*var\(--sev-{level}\)")

    def test_every_theme_and_mode_defines_the_scale(self) -> None:
        tokens = (SRC / "app" / "tokens.css").read_text(encoding="utf-8")
        for level in LEVELS:
            for suffix in ["", "-wash", "-solid"]:
                self.assertIn(f"--sev-{level}{suffix}:", tokens)
        dark_start = tokens.index('data-mode="dark"')
        self.assertIn("--sev-critical:", tokens[dark_start:])

    def test_contrast_of_text_and_border_in_all_six_sets(self) -> None:
        pairs = json.loads((ROOT / "design" / "v2" / "app-contrast-pairs.json").read_text(encoding="utf-8"))["pairs"]
        border = next(p for p in pairs if p["id"] == "sev-border")
        self.assertEqual(border["min"], 3)
        self.assertEqual(sorted(border["fg"]), sorted(f"--sev-{level}" for level in LEVELS))
        r = run("check_contrast_v2.py", "--app", "--no-report")
        self.assertEqual(r.returncode, 0, r.stdout)
        for theme in THEMES:
            for mode in ["light", "dark"]:
                self.assertRegex(r.stdout, rf"{theme}\s+{mode}\s+\d+/\d+ pairs pass")
        self.assertNotIn("FAIL", r.stdout)


if __name__ == "__main__":
    unittest.main()
