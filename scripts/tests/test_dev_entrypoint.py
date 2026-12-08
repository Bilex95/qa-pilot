"""Tests for frontend/dev-entrypoint.sh (D-145): the dev frontend container checks its two named volumes before the server starts.

The script runs on a temp folder (QAP_APP_DIR) with a stub `npm` first on the PATH, so no network and no Docker are needed.
"""
import hashlib
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from negative_support import BASH, ROOT

SCRIPT = ROOT / "frontend" / "dev-entrypoint.sh"


@unittest.skipUnless(BASH, "bash is not installed")
class DevEntrypoint(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="dev-entry-"))
        self.app = self.tmp / "app"
        (self.app / "node_modules").mkdir(parents=True)
        (self.app / "package-lock.json").write_bytes(b'{"lock": 1}\n')
        self.want = hashlib.sha256(b'{"lock": 1}\n').hexdigest()
        stubs = self.tmp / "stubs"
        stubs.mkdir()
        (stubs / "npm").write_bytes(b'#!/usr/bin/env bash\necho "npm $*" >> "$QAP_APP_DIR/npm-calls.txt"\nexit "${STUB_NPM_CODE:-0}"\n')
        (stubs / "npm").chmod(0o755)
        self.stubs = stubs

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_entry(self, npm_code=0):
        env = dict(os.environ)
        env["PATH"] = str(self.stubs) + os.pathsep + env.get("PATH", "")
        env["QAP_APP_DIR"] = str(self.app).replace("\\", "/")
        env["STUB_NPM_CODE"] = str(npm_code)
        r = subprocess.run([BASH, str(SCRIPT), "sh", "-c", "echo server-started"], capture_output=True, text=True, env=env, timeout=60)
        return r.returncode, r.stdout + r.stderr

    def npm_calls(self):
        f = self.app / "npm-calls.txt"
        return f.read_text().splitlines() if f.exists() else []

    def stamp(self):
        f = self.app / "node_modules" / ".qap-lock-sha"
        return f.read_text().strip() if f.exists() else None

    def test_a_matching_stamp_starts_the_server_without_npm(self):
        (self.app / "node_modules" / ".qap-lock-sha").write_text(self.want + "\n")
        rc, out = self.run_entry()
        self.assertEqual(rc, 0, out)
        self.assertIn("server-started", out)
        self.assertEqual(self.npm_calls(), [])

    def test_a_missing_stamp_runs_npm_ci_once_and_records_the_hash(self):
        rc, out = self.run_entry()
        self.assertEqual(rc, 0, out)
        self.assertEqual(self.npm_calls(), ["npm ci --no-audit --no-fund"])
        self.assertEqual(self.stamp(), self.want)
        self.assertIn("server-started", out)
        self.run_entry()  # the second start is quiet
        self.assertEqual(len(self.npm_calls()), 1)

    def test_a_stale_stamp_after_a_dependency_change_runs_npm_ci(self):
        (self.app / "node_modules" / ".qap-lock-sha").write_text("0" * 64 + "\n")
        self.run_entry()
        self.assertEqual(len(self.npm_calls()), 1)
        self.assertEqual(self.stamp(), self.want)

    def test_a_failing_npm_ci_warns_keeps_no_stamp_and_still_starts_the_server(self):
        rc, out = self.run_entry(npm_code=1)
        self.assertEqual(rc, 0, out)
        self.assertIn("WARNING npm ci failed", out)
        self.assertIsNone(self.stamp())  # the next start tries again
        self.assertIn("server-started", out)

    def test_an_unwritable_next_folder_stops_with_a_clear_message(self):
        (self.app / ".next").write_text("a file where the cache folder should be\n")
        rc, out = self.run_entry()
        self.assertEqual(rc, 1, out)
        self.assertIn(".next is not writable", out)
        self.assertNotIn("server-started", out)

    def test_compose_files_wire_it_in_and_the_prod_overrides_do_not_inherit_it(self):
        base = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        self.assertIn('command: ["sh", "/app/dev-entrypoint.sh", "npm", "run", "dev:docker"]', base)
        for name in ("docker-compose.ci.yml", "docker-compose.prod.yml"):  # the frontend of both runs the production server, never the dev script
            self.assertIn('command: ["node", "server.js"]', (ROOT / name).read_text(encoding="utf-8"), name)
        dockerfile = (ROOT / "frontend" / "Dockerfile").read_text(encoding="utf-8")
        self.assertIn("node_modules/.qap-lock-sha", dockerfile)
        self.assertIn('CMD ["sh", "/app/dev-entrypoint.sh", "npm", "run", "dev:docker"]', dockerfile)


if __name__ == "__main__":
    unittest.main()
