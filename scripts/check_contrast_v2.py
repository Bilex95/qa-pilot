#!/usr/bin/env python3
"""WCAG contrast check for the version 2 prototype tokens.

Reads design/v2/src/tokens.css and design/v2/contrast-pairs.json, resolves every token for
each brand theme (indigo, teal, coral) in both modes (light, dark), computes the WCAG 2.x
contrast ratio of every declared foreground and background pair, prints a table, writes
design/CONTRAST_V2.md and exits 1 if any pair is below its minimum.

Usage: python scripts/check_contrast_v2.py [--quiet]
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOKENS = ROOT / "design" / "v2" / "src" / "tokens.css"
PAIRS = ROOT / "design" / "v2" / "contrast-pairs.json"
REPORT = ROOT / "design" / "CONTRAST_V2.md"
THEMES = ["indigo", "teal", "coral"]
MODES = ["light", "dark"]


def strip_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def parse_rules(css: str) -> list[tuple[list[str], dict[str, str]]]:
    """Return (selectors, declarations) for every top level and media nested rule."""
    css = strip_comments(css)
    rules = []
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        sel_text, body = m.group(1).strip(), m.group(2)
        if sel_text.startswith("@"):
            continue
        selectors = [s.strip() for s in sel_text.split(",") if s.strip()]
        decls = {}
        for d in body.split(";"):
            if ":" in d:
                k, v = d.split(":", 1)
                k = k.strip()
                if k.startswith("--"):
                    decls[k] = v.strip()
        rules.append((selectors, decls))
    return rules


def selector_applies(selector: str, theme: str, mode: str) -> int | None:
    """Specificity score if the selector matches :root with the theme and mode attributes, else None."""
    if not selector.startswith(":root"):
        return None
    attrs = re.findall(r"\[data-([a-z]+)=\"([a-z]+)\"\]", selector)
    score = 1 + len(attrs)
    for name, value in attrs:
        if name == "theme" and value != theme:
            return None
        if name == "mode" and value != mode:
            return None
        if name not in ("theme", "mode"):
            return None  # density, motion: not part of colour resolution
    return score


def resolve_tokens(rules, theme: str, mode: str) -> dict[str, str]:
    applied: list[tuple[int, int, dict[str, str]]] = []
    for order, (selectors, decls) in enumerate(rules):
        scores = [s for s in (selector_applies(sel, theme, mode) for sel in selectors) if s is not None]
        if scores:
            applied.append((max(scores), order, decls))
    applied.sort(key=lambda t: (t[0], t[1]))
    tokens: dict[str, str] = {}
    for _, _, decls in applied:
        tokens.update(decls)
    return tokens


def resolve_value(name: str, tokens: dict[str, str], depth: int = 0) -> str:
    if name.startswith("#"):
        return name
    value = tokens.get(name)
    if value is None:
        raise KeyError(f"token {name} is not defined")
    m = re.fullmatch(r"var\((--[\w-]+)\)", value.strip())
    if m and depth < 10:
        return resolve_value(m.group(1), tokens, depth + 1)
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", value.strip()):
        raise ValueError(f"token {name} is not a plain hex colour: {value}")
    return value.strip()


def luminance(hex_color: str) -> float:
    h = hex_color.lstrip("#")
    rgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def ratio(a: str, b: str) -> float:
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def expand(spec, surfaces):
    return surfaces if spec == "$surfaces" else spec


def option(name: str, default: str | None = None) -> str | None:
    """`--name value` from the command line."""
    if name in sys.argv:
        i = sys.argv.index(name)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


def main() -> int:
    """Default: the shipped version 2 tokens and pairs, report design/CONTRAST_V2.md. `--app` adds the app only tokens
    (design/v2/app-tokens.css) to the token source and checks design/v2/app-contrast-pairs.json (report CONTRAST_V2_APP.md).
    `--tokens FILE`, `--pairs FILE` and `--report FILE` (or `--no-report`) let a test point the script at other files."""
    quiet = "--quiet" in sys.argv
    app = "--app" in sys.argv
    tokens_file = Path(option("--tokens") or TOKENS)
    pairs_file = Path(option("--pairs") or (ROOT / "design" / "v2" / "app-contrast-pairs.json" if app else PAIRS))
    report_file = Path(option("--report") or (ROOT / "design" / "CONTRAST_V2_APP.md" if app else REPORT))
    css = tokens_file.read_text(encoding="utf-8")
    if app:
        css += "\n" + (ROOT / "design" / "v2" / "app-tokens.css").read_text(encoding="utf-8")
    rules = parse_rules(css)
    data = json.loads(pairs_file.read_text(encoding="utf-8"))
    surfaces = data["surfaces"]
    failures: list[str] = []
    summary: dict[tuple[str, str], list[int]] = {}
    lines: list[str] = []
    worst: dict[tuple[str, str], tuple[float, str]] = {}

    for theme in THEMES:
        for mode in MODES:
            tokens = resolve_tokens(rules, theme, mode)
            passed = total = 0
            lines.append(f"\n### {theme} {mode}\n")
            lines.append("| Pair | Foreground | Background | Ratio | Min | Result |")
            lines.append("| --- | --- | --- | --- | --- | --- |")
            for pair in data["pairs"]:
                for fg in expand(pair["fg"], surfaces):
                    for bg in expand(pair["bg"], surfaces):
                        fv, bv = resolve_value(fg, tokens), resolve_value(bg, tokens)
                        r = ratio(fv, bv)
                        ok = r >= pair["min"]
                        total += 1
                        passed += ok
                        key = (theme, mode)
                        if key not in worst or r - pair["min"] < worst[key][0]:
                            worst[key] = (r - pair["min"], f"{pair['id']} {fg} on {bg} {r:.2f}")
                        lines.append(f"| {pair['id']} | `{fg}` {fv} | `{bg}` {bv} | {r:.2f} | {pair['min']} | {'pass' if ok else '**FAIL**'} |")
                        if not ok:
                            failures.append(f"{theme} {mode}: {pair['id']} {fg} {fv} on {bg} {bv} is {r:.2f}:1, needs {pair['min']}:1")
            summary[(theme, mode)] = [passed, total]

    head = [
        "# Contrast report, version 2 prototype",
        "",
        "Generated by `scripts/check_contrast_v2.py` from `design/v2/src/tokens.css` and `design/v2/contrast-pairs.json`. Do not edit by hand.",
        "Minimum ratios: 4.5 to 1 for text, 3 to 1 for large text and non text UI (WCAG 2.1 AA).",
        "",
        "## Summary",
        "",
        "| Theme | Mode | Pairs passed | Tightest pair (margin above its minimum) |",
        "| --- | --- | --- | --- |",
    ]
    for (theme, mode), (p, t) in summary.items():
        head.append(f"| {theme} | {mode} | {p} of {t} | {worst[(theme, mode)][1]} |")
    if "--no-report" not in sys.argv:
        report_file.write_text("\n".join(head + lines) + "\n", encoding="utf-8")

    for (theme, mode), (p, t) in summary.items():
        print(f"{theme:7} {mode:5} {p}/{t} pairs pass   tightest: {worst[(theme, mode)][1]}")
    print(f"TOTAL {sum(p for p, _ in summary.values())} of {sum(t for _, t in summary.values())} pairs")
    if failures:
        if not quiet:
            for f in failures:
                print("FAIL", f)
        print(f"CONTRAST FAILED: {len(failures)} pairs")
        return 1
    print("CONTRAST PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
