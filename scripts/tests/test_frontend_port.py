"""The dev frontend host port is QAP_FRONTEND_PORT, default 3001 (D-146): nothing may assume 3000 any more, CI sets 3000 itself."""
import re
import unittest

from negative_support import ROOT


def code_lines(path):
    for i, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip().startswith("//"):
            yield i, line


class FrontendPort(unittest.TestCase):
    def test_compose_publishes_the_configurable_port_and_the_backend_origin_follows_it(self):
        text = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        self.assertIn('"${QAP_FRONTEND_PORT:-3001}:3000"', text)
        self.assertIn("FRONTEND_ORIGIN: http://localhost:${QAP_FRONTEND_PORT:-3001}", text)
        self.assertNotIn('"3000:3000"', text)  # the container port stays 3000, the host port never is fixed

    def test_no_check_script_defaults_to_port_3000(self):
        scripts = sorted((ROOT / "e2e" / "scripts").glob("*.mjs"))
        self.assertGreater(len(scripts), 40)
        for path in scripts:
            for i, line in code_lines(path):
                self.assertIsNone(re.search(r"localhost:3000|127\.0\.0\.1:3000", line), f"{path.name}:{i} assumes host port 3000: {line.strip()}")

    def test_the_port_guard_and_the_helpers_read_the_variable(self):
        for name in ("dc.ps1", "dc-preflight.sh", "run-flows.ps1"):
            self.assertIn("QAP_FRONTEND_PORT", (ROOT / "scripts" / name).read_text(encoding="utf-8"), name)
        self.assertNotIn("localhost:3000", (ROOT / "scripts" / "frontend-gate.sh").read_text(encoding="utf-8"))

    def test_ci_publishes_on_3000_through_the_variable(self):
        text = (ROOT / ".github" / "actions" / "browser-stack" / "action.yml").read_text(encoding="utf-8")
        self.assertIn('echo "QAP_FRONTEND_PORT=3000" >> "$GITHUB_ENV"', text)

    def test_env_example_documents_the_default_without_a_value(self):
        text = (ROOT / ".env.example").read_text(encoding="utf-8")
        self.assertRegex(text, r"(?m)^QAP_FRONTEND_PORT=$")
        self.assertIn("3001", text)


if __name__ == "__main__":
    unittest.main()
