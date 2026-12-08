"""Fail on a hard coded hex colour outside the token file (REQ-064, I-27).

Every colour the product draws is a token: frontend/src/app/tokens.css is the only file allowed to hold a hex value (it is generated
from design/v2/src/tokens.css and design/v2/app-tokens.css). Scans .css, .ts, .tsx, .js, .jsx and .mjs files under frontend/src.
Usage: python scripts/check_no_hex.py [--root DIR] [--allow FILE ...]   (--root: a folder to scan instead of frontend/src, for tests)
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SCAN = ROOT / "frontend" / "src"
TOKEN_FILE = "tokens.css"
EXTENSIONS = {".css", ".ts", ".tsx", ".js", ".jsx", ".mjs"}
# #RGB, #RGBA, #RRGGBB, #RRGGBBAA that is not part of a longer word, an entity (&#123;) or an anchor such as #main
HEX = re.compile(r"(?<![\w&/#-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])")


def scan(root: Path, allow: set[str]) -> list[str]:
    problems: list[str] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file() or path.suffix not in EXTENSIONS or path.name == TOKEN_FILE or path.name in allow:
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            for match in HEX.finditer(line):
                problems.append(f"{path.relative_to(root).as_posix()}:{number}: {match.group(0)}")
    return problems


def main() -> int:
    args = sys.argv[1:]
    root = Path(args[args.index("--root") + 1]) if "--root" in args else DEFAULT_SCAN
    allow = {args[i + 1] for i, a in enumerate(args) if a == "--allow" and i + 1 < len(args)}
    problems = scan(root, allow)
    for p in problems:
        print("HEX", p)
    if problems:
        print(f"HEX COLOUR CHECK FAILED: {len(problems)} hard coded colours outside {TOKEN_FILE}: use a token (var(--name))")
        return 1
    print(f"HEX COLOUR CHECK PASSED: no hex colour outside {TOKEN_FILE}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
