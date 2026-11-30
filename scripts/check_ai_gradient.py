"""Fail when the AI gradient appears outside an AI surface (REQ-067, I-28).

The violet to cyan gradient (the --ai-* tokens) belongs to the AI icon, the Ask QA Pilot panel header, the AI home, suggestion
cards and AI badges, and nowhere else. Two rules, both on frontend/src (tokens.css, which defines the tokens, is skipped):
  1. In a stylesheet, a rule that reads an --ai-* token must have only selectors that contain an `.ai` class (.ai-slot, .ai-panel, ...).
  2. In TypeScript, a file may read an --ai-* token or put an `ai-...` class on an element only when it is an AI file: it lives
     under an `ai` folder, its name starts with `ai-`, or it is one of AI_FILES below.
Usage: python scripts/check_ai_gradient.py [--root DIR]   (--root: a folder to scan instead of frontend/src, for tests)
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SCAN = ROOT / "frontend" / "src"
TOKEN_FILE = "tokens.css"
STYLE = {".css"}
SCRIPT = {".ts", ".tsx", ".js", ".jsx", ".mjs"}
# The gradient and its stops, the gradient text stops and the glow. The flat AI tints (--ai-wash, --ai-line, --ai-ink, --ai-mark)
# are not the gradient and stay free for the version 1 suggestion cards.
AI_TOKEN = re.compile(r"--ai-(?:gradient|from|to|text-from|text-to|glow)[\w-]*")
AI_CLASS_IN_SELECTOR = re.compile(r"\.ai(?![\w])|\.ai-[\w-]+")
AI_CLASS_IN_CODE = re.compile(r"""class(?:Name)?\s*=[^\n]*(?<![\w-])ai-[a-z][\w-]*""")
COMMENT = re.compile(r"/\*.*?\*/", re.S)
RULE = re.compile(r"([^{};]+)\{([^{}]*)\}")
# AI surfaces that live in another module's folder: the top bar AI icon slot, the release summary card, the test case generator card
AI_FILES = {"header-slots.tsx", "release-summary-panel.tsx", "case-generator.tsx"}


def is_ai_file(path: Path, root: Path) -> bool:
    parts = path.relative_to(root).parts
    return "ai" in parts[:-1] or path.name.startswith("ai-") or path.name in AI_FILES


def scan_style(path: Path, root: Path) -> list[str]:
    text = COMMENT.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), path.read_text(encoding="utf-8"))
    problems: list[str] = []
    for rule in RULE.finditer(text):
        selectors, body = rule.group(1), rule.group(2)
        if not AI_TOKEN.search(body) or selectors.lstrip().startswith("@"):
            continue
        line = text.count("\n", 0, rule.start(2)) + 1
        for selector in (s.strip() for s in selectors.split(",")):
            if selector and not AI_CLASS_IN_SELECTOR.search(selector):
                problems.append(f"{path.relative_to(root).as_posix()}:{line}: '{selector}' uses an AI token but is not an .ai selector")
    return problems


def scan_script(path: Path, root: Path) -> list[str]:
    if is_ai_file(path, root):
        return []
    problems: list[str] = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if AI_TOKEN.search(line) or AI_CLASS_IN_CODE.search(line):
            problems.append(f"{path.relative_to(root).as_posix()}:{number}: AI gradient or AI class used outside an AI file")
    return problems


def scan(root: Path) -> list[str]:
    problems: list[str] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file() or path.name == TOKEN_FILE:
            continue
        if path.suffix in STYLE:
            problems += scan_style(path, root)
        elif path.suffix in SCRIPT:
            problems += scan_script(path, root)
    return problems


def main() -> int:
    args = sys.argv[1:]
    root = Path(args[args.index("--root") + 1]) if "--root" in args else DEFAULT_SCAN
    problems = scan(root)
    for p in problems:
        print("AI GRADIENT", p)
    if problems:
        print(f"AI GRADIENT CHECK FAILED: {len(problems)} uses outside AI surfaces (REQ-067)")
        return 1
    print("AI GRADIENT CHECK PASSED: the AI gradient is used only on AI surfaces")
    return 0


if __name__ == "__main__":
    sys.exit(main())
