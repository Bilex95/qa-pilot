"""Shared helpers of the negative gate tests (test_negative_checks.py, test_negative_browser.py).

A negative test feeds a check a KNOWN BAD input and asserts two things: the check fails (non zero exit) and no gate marker is written. A
silenced check (an exit code swallowed, a PASS line printed without evidence) then fails here instead of reaching a push. Each test builds a
throwaway git repository with LF copies of the real scripts, so the real wrappers run, with stub commands first on the PATH where the real
command (docker, npx, pytest) is too heavy for a unit test.
"""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
ROOT = SCRIPTS.parent


def find_bash():
    for c in (r"C:\Program Files\Git\bin\bash.exe", r"C:\Program Files (x86)\Git\bin\bash.exe"):
        if os.path.exists(c):
            return c
    return shutil.which("bash")


BASH = find_bash()
NODE = shutil.which("node")


class Sandbox(unittest.TestCase):
    """A temp git repo with the gate scripts, a stubs dir for the PATH, and helpers to run bash scripts in it."""

    COPY = ("gate-marker.sh", "gate-guard.sh", "gate-report.sh")

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="neg-gate-")
        self.repo = Path(self.tmp) / "repo"
        self.stubs = Path(self.tmp) / "stubs"
        (self.repo / "scripts").mkdir(parents=True)
        self.stubs.mkdir()
        self.copy_script(*self.COPY)
        self.git("init", "-q")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "user.name", "t")
        self.git("config", "core.autocrlf", "false")
        (self.repo / ".gitignore").write_text(".gate/\n")
        self.add_file("README.md", "hello\n")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "init")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.repo, capture_output=True, text=True, check=True).stdout

    def add_file(self, rel, text):
        p = self.repo / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(text.replace("\r\n", "\n").encode("utf-8"))
        return p

    def copy_script(self, *names):
        for n in names:
            self.add_file(f"scripts/{n}", (SCRIPTS / n).read_bytes().decode("utf-8"))

    def stub(self, name, body):
        """A command that shadows the real one on the PATH."""
        p = self.stubs / name
        p.write_bytes(("#!/usr/bin/env bash\n" + body).replace("\r\n", "\n").encode("utf-8"))
        p.chmod(0o755)  # Linux needs the executable bit (Git for Windows runs a script by its shebang)
        return p

    def run_cmd(self, args, env=None, timeout=120):
        e = dict(os.environ)
        e["PATH"] = str(self.stubs) + os.pathsep + e.get("PATH", "")
        for k in ("SEED_USER_PASSWORD", "STUB_OUT", "STUB_CODE", "CI_PYTEST_COMPOSE", "NEWMAN_RUNNER", "FLOWS_AI_MOCK", "PYTEST_TIMEOUT"):
            e.pop(k, None)
        e.update(env or {})
        r = subprocess.run(args, cwd=self.repo, capture_output=True, text=True, env=e, timeout=timeout)
        return r.returncode, r.stdout + r.stderr

    def bash(self, script, *args, env=None, timeout=120):
        return self.run_cmd([BASH, f"scripts/{script}", *args], env=env, timeout=timeout)

    def marker_path(self, check):
        return self.repo / ".gate" / "markers" / f"{check}.marker"

    def has_marker(self, check):
        return self.marker_path(check).exists()

    def plant_marker(self, check):
        """A clean marker from an earlier passing run: a failing run must remove it, not leave it standing."""
        self.bash("gate-marker.sh", "write", check, "9", "full suite")
        self.assertTrue(self.has_marker(check), "could not plant the marker")
