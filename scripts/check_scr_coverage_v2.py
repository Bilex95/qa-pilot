#!/usr/bin/env python3
"""Screen coverage of the version 2 prototype (Stage 7 step 4).

Compares three things:
  1. the SCR ids and names in docs/requirements/SCREEN_INVENTORY.md,
  2. design/v2/scr-map.json (each SCR id mapped to a registered screen id and the states that show it,
     or null with the part that will build it),
  3. the screens the built prototype registers (design/reference/approved-v2.html run in Chromium through the
     Playwright in e2e/node_modules, read from window.QAP.screens(); if that cannot run, the sources in
     design/v2/src are parsed with a regex and the report says so).

Reports covered, pending per part and unknown ids. Exit 1 when the map is inconsistent: an SCR id missing from the map,
a map id that is not in the inventory, a mapped screen that is not registered, a mapped state the screen does not list.
--final additionally fails when any SCR is still null (use it when part 4 is done).

Usage: python scripts/check_scr_coverage_v2.py [--final] [--no-browser]
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INVENTORY = ROOT / "docs" / "requirements" / "SCREEN_INVENTORY.md"
MAP = ROOT / "design" / "v2" / "scr-map.json"
BUILT = ROOT / "design" / "reference" / "approved-v2.html"
SRC = ROOT / "design" / "v2" / "src"

NODE_SNIPPET = """
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(process.argv[1]).href);
await page.waitForSelector('#main', { timeout: 8000 });
const screens = await page.evaluate(() => window.QAP.screens().map(s => ({ id: s.id, states: s.states, roles: s.roles })));
console.log(JSON.stringify(screens));
await browser.close();
"""


def inventory_ids() -> dict[str, str]:
    """SCR id to screen name, in file order, from the table rows of the inventory."""
    out: dict[str, str] = {}
    for line in INVENTORY.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\|\s*(SCR-\d+)\s*\|\s*([^|]+?)\s*\|", line)
        if m and m.group(1) not in out:
            out[m.group(1)] = m.group(2)
    return out


def registry_from_browser() -> dict[str, dict] | None:
    node = shutil.which("node")
    if not node or not BUILT.exists():
        return None
    try:
        res = subprocess.run(
            [node, "--input-type=module", "-e", NODE_SNIPPET, str(BUILT)],
            cwd=ROOT / "e2e", capture_output=True, text=True, timeout=90,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        data = json.loads(res.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        return None
    return {s["id"]: s for s in data}


def registry_from_sources() -> dict[str, dict]:
    """Fallback: ids only, parsed with a regex. Screens registered in a loop are missed, and states are not known."""
    ids: dict[str, dict] = {}
    for f in sorted(SRC.glob("*.js")):
        for m in re.finditer(r"registerScreen\(\{[^}]*?\bid:\s*'([^']+)'", f.read_text(encoding="utf-8")):
            ids[m.group(1)] = {"id": m.group(1), "states": None}
    return ids


def main() -> int:
    final = "--final" in sys.argv
    inv = inventory_ids()
    raw = json.loads(MAP.read_text(encoding="utf-8"))["map"]
    reg = None if "--no-browser" in sys.argv else registry_from_browser()
    source = "browser (window.QAP)"
    if reg is None:
        reg = registry_from_sources()
        source = "sources (regex, browser run unavailable: screens registered in loops and states are not checked)"

    problems: list[str] = []
    covered: list[str] = []
    pending: dict[str, list[str]] = defaultdict(list)

    for scr in inv:
        if scr not in raw:
            problems.append(f"{scr} ({inv[scr]}) is in the inventory but not in scr-map.json")
    for scr, ent in raw.items():
        if scr not in inv:
            problems.append(f"unknown id: {scr} is in scr-map.json but not in the inventory")
            continue
        sid = ent.get("screen")
        if sid is None:
            part = ent.get("part")
            if not part:
                problems.append(f"{scr}: screen is null and no part is named")
            pending[part or "?"].append(scr)
            stub = ent.get("stub")
            if stub and stub not in reg:
                problems.append(f"{scr}: stub {stub} is not registered")
            continue
        if sid not in reg:
            problems.append(f"{scr}: screen {sid} is not registered in the prototype")
            continue
        states = reg[sid].get("states")
        if states is not None:
            missing = [s for s in ent.get("states", []) if s not in states]
            if missing:
                problems.append(f"{scr}: screen {sid} does not list the states {', '.join(missing)}")
        covered.append(scr)

    extras = json.loads(MAP.read_text(encoding="utf-8")).get("extras", {})
    mapped = {e.get("screen") for e in raw.values()} | {e.get("stub") for e in raw.values()}
    # A registered screen that is not an SCR of its own (the in app pricing variant, the extension popup) is listed under
    # "extras" in the map with the reason. Only the screen id (the first word of the key) counts.
    explained = {k.split(" ")[0] for k in extras}
    unmapped = sorted(i for i in reg if i not in mapped and i not in explained)
    for k in explained:
        if k not in reg:
            problems.append(f"extras names {k}, which is not a registered screen")

    total = len(inv)
    print(f"SCR coverage (registry from {source})")
    print(f"  inventory: {total} screens, map: {len(raw)} entries, registered screens: {len(reg)}")
    print(f"  covered: {len(covered)} of {total}")
    npend = sum(len(v) for v in pending.values())
    print(f"  pending: {npend}")
    for part in sorted(pending):
        ids = pending[part]
        print(f"    part {part}: {len(ids)} ({', '.join(i.replace('SCR-', '') for i in ids)})")
    print(f"  registered but not mapped to an SCR: {', '.join(unmapped) if unmapped else 'none'}")
    if problems:
        print(f"  UNKNOWN OR INCONSISTENT: {len(problems)}")
        for p in problems:
            print(f"   - {p}")
    else:
        print("  unknown ids: none")

    if problems:
        print("SCR COVERAGE FAILED")
        return 1
    if explained:
        print(f"  explained in the map (not an SCR of their own): {', '.join(sorted(explained))}")
    if final and npend:
        print(f"SCR COVERAGE FAILED (--final): {npend} screens are still null")
        return 1
    if final and unmapped:
        print(f"SCR COVERAGE FAILED (--final): registered screens with no SCR and no explanation: {', '.join(unmapped)}")
        return 1
    print("SCR COVERAGE OK" + ("" if final else " (not final: pending screens are expected until part 4 is done)"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
