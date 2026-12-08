"""Generate frontend/src/app/globals.css from the locked prototype (D-043).

Run from the repo root: python scripts/build_globals_css.py [--check]
--check exits 1 when the committed file differs from what would be generated (used in CI).

Prototype only UI (the dev toolbar and the "View as" role switcher) is removed selector by selector:
a rule that also styles real components keeps its other selectors (the Stage 3 bug was dropping whole
lines, which removed the 44 px input rule because it also listed `.role-switch select`).
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "design" / "reference" / "approved.html"
OUT = ROOT / "frontend" / "src" / "app" / "globals.css"
PROTOTYPE_ONLY = re.compile(r"\.devbar|\.role-switch|\.rs-label|body\.clean")


def strip_prototype_selectors(css: str) -> str:
    out: list[str] = []
    for rule in re.split(r"(?<=\})", css):
        m = re.match(r"(\s*)([^{}@]+?)(\s*\{[^{}]*\})\s*$", rule, re.S)
        if not m or not PROTOTYPE_ONLY.search(m.group(2)):
            out.append(rule)
            continue
        kept = [s.strip() for s in m.group(2).split(",") if not PROTOTYPE_ONLY.search(s)]
        if kept:
            out.append(f"{m.group(1)}{', '.join(kept)}{m.group(3)}")
    return "".join(out)


# The version 1 component rules keep their class names and token names (I-28 to I-30 restyle them). Since I-27 their colours come from
# tokens.css (design/v2/src/tokens.css): the version 1 colour tokens below are aliases of the version 2 tokens, so a theme, mode or
# density change reaches every screen. Geometry (type scale, spacing, radii, layout sizes) stays as the version 1 prototype has it.
KEEP_PREFIXES = ("fs-", "lh-", "fw-", "sp-", "r-")
KEEP_NAMES = ("sidebar-w", "header-h", "content-max")
ALIASES = """  /* Version 1 names, resolved from tokens.css (do not add hex colours here) */
  --paper: var(--page); --surface: var(--card); --surface-sunk: var(--sunken);
  --ink: var(--text); --ink-2: var(--text-2); --ink-3: var(--text-3);
  --line: var(--border); --line-strong: var(--border-strong);
  --primary: var(--brand); --primary-hover: var(--brand-hover); --primary-wash: var(--brand-wash); --on-primary: var(--on-brand);
  --sidebar: var(--nav-bg); --sidebar-ink: var(--nav-text); --sidebar-active: var(--nav-active-bg);
  --ai-mark: var(--ai-line);
  --ok: var(--success); --ok-wash: var(--success-wash); --warn: var(--warning); --warn-wash: var(--warning-wash);
  --chart-bar: var(--brand); --shadow-float: var(--shadow-3);"""

# (pattern, replacement): every colour literal of the version 1 component rules becomes a token. Each must match at least once.
PATCHES: list[tuple[str, str]] = [
    (r"@media \(prefers-reduced-motion: reduce\) \{[^\n]*\}\n",
     "@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }\n"
     ':root[data-motion="reduced"] *, :root[data-motion="reduced"] *::before, :root[data-motion="reduced"] *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }\n'),
    (r":focus-visible \{ outline: 2px solid var\(--primary\);", ":focus-visible { outline: 2px solid var(--focus);"),
    (r"box-shadow: var\(--focus\)", "box-shadow: 0 0 0 3px color-mix(in srgb, var(--focus) 35%, transparent)"),
    (r"background: var\(--ink\); color: #fff;", "background: var(--ink); color: var(--page);"),  # the skip link, the tip and the toast
    (r"background: #fff; transition: transform \.15s;", "background: var(--on-solid); transition: transform var(--dur) var(--ease);"),
    (r"transition: background \.15s;", "transition: background-color var(--dur) var(--ease);"),
    (r"\.st-(\w+) \{ background: (?!transparent)[^;]*; color: [^;]*; \}", r".st-\1 { background: var(--st-\1-wash); color: var(--st-\1); }"),
    (r"#17663F", "var(--success)"), (r"#1C4E9E", "var(--info)"), (r"#6B4100", "var(--warning)"), (r"#8E1C13", "var(--danger)"),
    (r"font-weight: var\(--fw-bold\); color: #fff; flex: none;", "font-weight: var(--fw-bold); color: var(--on-solid); flex: none;"),
    (r"(\.brand(?::hover)? \{[^}]*?color: )#fff;", r"\1var(--nav-on-active);"),
    (r"#8D9AAA", "var(--nav-text-muted)"),
    (r"(\.nav a(?::hover|\[aria-current=\"page\"\]) \{[^}]*?color: )#fff;", r"\1var(--nav-on-active);"),
    (r"#5FC3BC", "var(--brand-nav)"), (r"#263345", "var(--nav-border)"),
    (r"background: var\(--primary\); color: #fff; display: grid;", "background: var(--primary); color: var(--on-primary); display: grid;"),
    (r"#FAFBFA", "var(--hover)"),
    (r"border: 1px solid #E8C98A; background: #FFF9EC;", "border: 1px solid var(--warning-solid); background: var(--warning-wash);"),
    (r"#F0E0BC", "var(--border)"),
    (r"rgba\(154,116,0,\.18\)", "color-mix(in srgb, var(--ai-line) 18%, transparent)"),
    (r"rgba\(154,116,0,\.4\)", "color-mix(in srgb, var(--ai-line) 40%, transparent)"),
    (r"(\.result-btns button\[aria-pressed=\"true\"\]\.\w+ \{ background: var\(--res-\w+\); color: )#fff;", r"\1var(--on-solid);"),
    (r"border: 1px solid #F2B8B2; background: #FFF6F5;", "border: 1px solid var(--danger-solid); background: var(--danger-wash);"),
    (r"linear-gradient\(90deg, #E8EBE7 0%, #F2F4F1 50%, #E8EBE7 100%\)", "linear-gradient(90deg, var(--sunken) 0%, var(--hover) 50%, var(--sunken) 100%)"),
    (r"#DCE3EA", "var(--nav-text)"), (r"(\.auth-side h1 \{[^}]*?color: )#fff;", r"\1var(--nav-on-active);"), (r"#AEBBC8", "var(--nav-text-muted)"),
    (r"background: #FFFFFF; color: var\(--ink\);", "background: var(--card); color: var(--ink);"),
    (r"border: 2px solid rgba\(255,255,255,\.4\); border-top-color: #fff;",
     "border: 2px solid color-mix(in srgb, var(--on-primary) 40%, transparent); border-top-color: var(--on-primary);"),
    (r"rgba\(24,34,47,\.45\)", "var(--scrim)"),
    (r"\.toast\.error \{ background: #7E1810; \}", ".toast.error { background: var(--danger-solid); color: var(--on-danger); }"),
    (r"\.res-(pass|fail|blocked|skipped) \{ color: var\(--res-\1\); \}", r".res-\1 { color: var(--res-\1-text); }"),
    (r"transition: transform \.2s, visibility \.2s;", "transition: transform var(--dur) var(--ease), visibility var(--dur);"),
    (r"transition: transform \.2s;", "transition: transform var(--dur) var(--ease);"),
]


def apply_patches(rest: str) -> str:
    for pattern, repl in PATCHES:
        rest, n = re.subn(pattern, repl, rest)
        assert n, f"patch matched nothing, the prototype changed: {pattern}"
    left = re.findall(r"#[0-9A-Fa-f]{3,8}\b(?![-\w])", re.sub(r"\n#[a-z-]+ \{", "\n", rest))
    assert not left, f"hex colours left in the component rules: {sorted(set(left))}"
    return rest


def build() -> str:
    html = SRC.read_text(encoding="utf-8")
    css = html.split("<style>", 1)[1].split("</style>", 1)[0]
    root_match = re.search(r":root \{(.*?)\n\}", css, re.S)
    assert root_match, "no :root block in the prototype"
    root = root_match.group(1)
    rest = css[root_match.end():]
    rest = re.sub(r"\n/\* Prototype dev toolbar.*?(?=\n/\* =)", "\n", rest, flags=re.S)
    rest = strip_prototype_selectors(rest)
    assert not PROTOTYPE_ONLY.search(rest), "prototype only selectors left"
    rest = apply_patches(rest)
    decls = re.findall(r"--([a-z0-9-]+):\s*([^;]+);", re.sub(r"/\*.*?\*/", "", root, flags=re.S))
    tokens = [name for name, _ in decls]
    skip = ("font", "fs-", "lh-", "fw-", "sp-", "r-", "shadow", "sidebar-w", "header-h", "content-max", "focus")
    colours = [t for t in tokens if not t.startswith(skip)]
    kept = [f"--{n}: {v.strip()};" for n, v in decls if n.startswith(KEEP_PREFIXES) or n in KEEP_NAMES]
    theme = ["@theme inline {", *[f"  --color-{t}: var(--{t});" for t in colours],
             "  --font-sans: var(--font-ui);", "  --font-mono: var(--font-mono);",
             "  --radius-sm: var(--r-sm);", "  --radius-md: var(--r-md);", "  --radius-lg: var(--r-lg);",
             "  --shadow-float: var(--shadow-float);", "}"]
    root_out = "\n  /* Geometry of the version 1 prototype (type scale, spacing, radius, layout) */\n  " + "\n  ".join(kept) + "\n" + ALIASES
    return (
        "/* QA Pilot styles. Generated by scripts/build_globals_css.py from the locked prototype\n"
        "   design/reference/approved.html (D-043). Colours, fonts, shadows and motion come from tokens.css (I-27). Do not edit by hand. */\n"
        '@import "tailwindcss";\n\n'
        f":root {{{root_out}\n}}\n\n"
        "/* Tokens as Tailwind theme values: bg-primary, text-ink-3, border-line, font-mono ... */\n"
        + "\n".join(theme) + "\n\n"
        f"@layer components {{\n{rest.strip()}\n}}\n"
    )


if __name__ == "__main__":
    css = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8").replace("\r\n", "\n") if OUT.exists() else ""
        if current != css:
            print("globals.css is out of date: run python scripts/build_globals_css.py")
            sys.exit(1)
        print("globals.css matches the prototype")
        sys.exit(0)
    OUT.write_text(css, encoding="utf-8", newline="\n")
    print(f"Wrote {OUT.relative_to(ROOT)} ({len(css.splitlines())} lines)")
