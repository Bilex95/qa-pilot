"""No script may shut WSL or a distro down (owner, 8 Dec 2026, D-152): other projects' containers run there.

Scripts stop only QA Pilot's own containers. Every file under scripts/ is read; comment lines and these tests are left out.
"""
import re
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent.parent
# any `--shutdown` or `--terminate` argument, and the short form `wsl -t <distro>`
FORBIDDEN = re.compile(r"--shutdown\b|--terminate\b|\bwsl(?:\.exe)?['\"]?\s+(?-i:-t)\b", re.IGNORECASE)
SUFFIXES = {".ps1", ".psm1", ".sh", ".py", ".mjs", ".js", ".cmd", ".bat"}


def offences(text):
    return [line.strip() for line in text.splitlines() if not line.lstrip().startswith(("#", "//")) and FORBIDDEN.search(line)]


class NoWslShutdown(unittest.TestCase):
    def test_no_script_stops_wsl(self):
        files = [p for p in SCRIPTS.rglob("*") if p.suffix.lower() in SUFFIXES and "tests" not in p.relative_to(SCRIPTS).parts]
        self.assertGreater(len(files), 30, "the scan found too few scripts")
        found = {p.relative_to(SCRIPTS).as_posix(): hits for p in files if (hits := offences(p.read_text(encoding="utf-8-sig")))}
        self.assertEqual(found, {})

    def test_the_pattern_catches_each_form(self):
        for line in ("& wsl.exe --shutdown", "wsl --terminate Ubuntu", "wsl.exe -t Ubuntu", "& wsl.exe @('--shutdown')"):
            self.assertTrue(offences(line), line)
        for line in ("# never wsl --shutdown", "& wsl.exe -d $distro -- bash x.sh stop"):
            self.assertEqual(offences(line), [], line)


if __name__ == "__main__":
    unittest.main()
