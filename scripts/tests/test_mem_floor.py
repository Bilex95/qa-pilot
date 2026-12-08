"""The one memory threshold (BL-083): scripts/mem-floor.ps1 refuses below 1.5 GB free and when memory cannot be read, and every script
that starts a heavy job calls it. Get-CimInstance is replaced by a function of the calling shell, so no test depends on this machine."""
import shutil
import subprocess
import unittest

from negative_support import SCRIPTS

PS = shutil.which("pwsh") or shutil.which("powershell")
KB_PER_GB = 1024 * 1024


@unittest.skipUnless(PS, "PowerShell is not installed")
class MemoryFloor(unittest.TestCase):
    def run_with(self, body):
        script = str(SCRIPTS / "mem-floor.ps1")
        command = "function Get-CimInstance { %s }; & '%s'; exit $LASTEXITCODE" % (body, script)
        return subprocess.run([PS, "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], capture_output=True, text=True, timeout=120)

    def free(self, gb):
        return self.run_with("[pscustomobject]@{ FreePhysicalMemory = %d }" % int(gb * KB_PER_GB))

    def test_enough_memory_lets_the_job_start(self):
        for gb in (1.5, 2.33, 8):
            with self.subTest(gb=gb):
                self.assertEqual(self.free(gb).returncode, 0)

    def test_below_the_threshold_refuses(self):
        for gb in (1.49, 0.5):
            with self.subTest(gb=gb):
                result = self.free(gb)
                self.assertEqual(result.returncode, 3, result.stderr)
                self.assertIn("below the 1.5 GB threshold", result.stderr)

    def test_memory_that_cannot_be_read_refuses(self):
        for body in ("throw 'no WMI'", "[pscustomobject]@{ FreePhysicalMemory = $null }", ""):
            with self.subTest(body=body):
                result = self.run_with(body)
                self.assertEqual(result.returncode, 3, result.stderr)
                self.assertIn("cannot be read", result.stderr)


class HeavyScriptsUseTheOneThreshold(unittest.TestCase):
    def test_every_script_that_starts_a_heavy_job_calls_it_and_stops_on_refusal(self):
        for name in ("with-wsl.ps1", "prod-run.ps1", "prod-flows.ps1", "newman.ps1"):
            with self.subTest(script=name):
                text = (SCRIPTS / name).read_text(encoding="utf-8-sig")
                self.assertRegex(text, r"'mem-floor\.ps1'\)\r?\nif \(\$LASTEXITCODE -ne 0\) \{ exit \$LASTEXITCODE \}")


if __name__ == "__main__":
    unittest.main()
