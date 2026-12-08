"""The memory watchdog (BL-086): a fake memory reading trips it, the job really stops, no gate marker stays, BL-083 gets the record.

The real mem-watch.ps1, mem-job.ps1, mem-monitor.ps1, mem-read.ps1 and mem-floor.ps1 run in a throwaway repository. Only mem-stop.ps1 (the
WSL side) is replaced, so no test touches Docker; mem-stop.sh has its own test with a stub docker. The fake reading can only lower the real
one. In the CI frontend job (QAP_REQUIRE_BROWSER_TESTS=1) a missing PowerShell is a failure, not a skip.
"""
import os
import shutil
import subprocess
import time
import unittest

from negative_support import BASH, SCRIPTS, Sandbox

PS = shutil.which("pwsh") or shutil.which("powershell")
REQUIRED = os.environ.get("QAP_REQUIRE_BROWSER_TESTS") == "1"
ROW = "| BL-083 | layout memory | owner |\n"

# a job with a child process that keeps writing: both must be gone after a trip
JOB = r"""param([string]$Reading, [switch]$Flag, [string[]]$Items)
Write-Output "job tag $env:QAP_MEM_WATCH flag $Flag items $($Items -join '+')"
if (-not $Reading) { exit 7 }
New-Item -ItemType Directory -Force .gate/markers | Out-Null
Set-Content .gate/markers/frontend.marker 'written by the job'
$beat = "while (`$true) { Add-Content '$PWD/.gate/beat.txt' x; Start-Sleep -Milliseconds 200 }"
$enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($beat))
$shell = (Get-Process -Id $PID).Path
$hidden = @{}
if ([IO.Path]::DirectorySeparatorChar -eq '\') { $hidden = @{ WindowStyle = 'Hidden' } }
Start-Process -FilePath $shell -ArgumentList @('-NoProfile', '-EncodedCommand', $enc) @hidden
while (-not (Test-Path .gate/beat.txt)) { Start-Sleep -Milliseconds 100 }
Set-Content $env:QAP_MEMWATCH_FAKE_FILE $Reading
Start-Sleep -Seconds 90
Set-Content .gate/finished.txt 'the job was not stopped'
"""
CALL = ("& ./scripts/mem-watch.ps1 -Script (Join-Path $PWD 'job.ps1') -Backlog (Join-Path $PWD 'record.md') -Bound @{ %s }; "
        "exit $LASTEXITCODE")
REAL_BACKLOG = SCRIPTS.parent / "docs" / "BACKLOG.md"


class Watchdog(Sandbox):
    def setUp(self):
        super().setUp()
        if not PS:
            if REQUIRED:
                self.fail("PowerShell is required here for the watchdog tests")
            self.skipTest("PowerShell is not installed")
        self.copy_script("mem-watch.ps1", "mem-job.ps1", "mem-monitor.ps1", "mem-read.ps1", "mem-floor.ps1")
        self.add_file("scripts/mem-stop.ps1", "param($JobId)\nSet-Content (Join-Path (Split-Path -Parent $PSScriptRoot) '.gate/stopped.txt') $JobId\n")
        self.add_file("record.md", ROW)
        self.add_file("docs/BACKLOG.md", ROW)
        self.add_file("job.ps1", JOB)
        before = REAL_BACKLOG.read_bytes()
        # after every test, tripped or not: the repository's own backlog is byte for byte what it was
        self.addCleanup(lambda: self.assertEqual(REAL_BACKLOG.read_bytes(), before, "a test wrote the real docs/BACKLOG.md"))
        self.fake = self.repo / ".gate" / "fake-free-gb"
        self.fake.parent.mkdir(exist_ok=True)
        self.fake.write_text("100")

    def watch(self, bound):
        env = dict(os.environ, QAP_MEMWATCH_FAKE_FILE=str(self.fake))
        env.pop("QAP_MEM_WATCH", None)
        # output goes to a file: a surviving child could otherwise hold a pipe open and hide the failure behind a timeout
        log = self.repo / ".gate" / "watch.txt"
        with log.open("w") as out:
            code = subprocess.run([PS, "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", CALL % bound], cwd=self.repo,
                                  stdout=out, stderr=subprocess.STDOUT, env=env, timeout=240).returncode
        return code, log.read_text(errors="replace")

    def backlog(self):
        # the record goes to the file named by -Backlog, not to the repository's default one
        self.assertEqual((self.repo / "docs" / "BACKLOG.md").read_text(encoding="utf-8"), ROW)
        return (self.repo / "record.md").read_text(encoding="utf-8")

    def assert_stopped(self, reading, reason):
        code, out = self.watch("Reading = '%s'" % reading)
        self.assertEqual(code, 3, out)
        self.assertIn("STOPPED for memory", out)
        self.assertFalse((self.repo / ".gate" / "finished.txt").exists(), out)
        beat = self.repo / ".gate" / "beat.txt"
        size = beat.stat().st_size
        time.sleep(1.5)
        self.assertEqual(beat.stat().st_size, size, "the child process of the job is still running")
        self.assertFalse(self.has_marker("frontend"), "a stopped job left a gate marker")
        tag = (self.repo / ".gate" / "stopped.txt").read_text().strip()
        self.assertIn("job tag " + tag, out)  # the WSL side is told which job to stop
        self.assertRegex(self.backlog(), r"^\| BL-083 \| layout memory Watchdog .* UTC: stopped job\.ps1 \(.*%s.*\)\. \| owner \|" % reason)

    def test_low_memory_stops_the_job_and_its_children_and_records_it(self):
        self.assert_stopped("0.5", "below the 1.5 GB threshold")

    def test_unreadable_memory_stops_the_job(self):
        self.assert_stopped("unreadable", "could not be read")

    def test_low_memory_before_the_start_means_no_start(self):
        for reading in ("0.5", "unreadable"):
            with self.subTest(reading=reading):
                self.fake.write_text(reading)
                code, out = self.watch("")
                self.assertEqual(code, 3, out)
                self.assertNotIn("job tag", out)
                self.assertEqual(self.backlog(), ROW)

    def test_a_healthy_job_keeps_its_exit_code_arguments_and_output(self):
        code, out = self.watch("Flag = [switch]$true; Items = [string[]]@('390,1440', \"it's\")")
        self.assertEqual(code, 7, out)
        self.assertIn("flag True items 390,1440+it's", out)
        self.assertEqual(self.backlog(), ROW)
        self.assertEqual(list((self.repo / ".gate").glob("mem-watch-*")), [])


@unittest.skipUnless(BASH, "bash is not installed")
class LinuxSideStop(Sandbox):
    def test_only_this_projects_containers_are_stopped_and_nothing_is_removed(self):
        self.copy_script("mem-stop.sh")
        self.stub("docker", 'echo "$@" >> "$DOCKER_LOG"\n[ "$1" != "ps" ] || echo abc123\n')
        log = self.repo / "docker.log"
        code, out = self.bash("mem-stop.sh", "job-1", env={"DOCKER_LOG": log.as_posix(), "COMPOSE_PROJECT_NAME": ""})
        self.assertEqual(code, 0, out)
        self.assertEqual(log.read_text().split("\n")[:2], ["ps -q --filter label=com.docker.compose.project=qa-pilot", "stop -t 5 abc123"])

    def test_a_missing_job_id_is_refused(self):
        self.copy_script("mem-stop.sh")
        self.assertEqual(self.bash("mem-stop.sh")[0], 2)

    @unittest.skipUnless(os.path.isdir("/proc/self") and os.name == "posix", "needs Linux /proc")
    def test_only_the_processes_of_this_job_are_killed(self):
        self.copy_script("mem-stop.sh")
        self.stub("docker", "exit 0\n")
        mine = subprocess.Popen(["sleep", "60"], env=dict(os.environ, QAP_MEM_WATCH="job-1"))
        other = subprocess.Popen(["sleep", "60"], env=dict(os.environ, QAP_MEM_WATCH="job-2"))
        try:
            self.bash("mem-stop.sh", "job-1")
            self.assertEqual(mine.wait(timeout=10), -9)
            self.assertIsNone(other.poll())
        finally:
            mine.kill()
            other.kill()


class HeavyScriptsRunUnderTheWatchdog(unittest.TestCase):
    def test_every_heavy_path_starts_the_watchdog(self):
        names = ("with-wsl", "prod-run", "prod-flows", "newman", "gate", "layout-check", "py-checks", "py-test", "frontend-gate",
                 "run-flows", "e2e", "conventions", "migration-check", "pip-audit", "api-types", "backup-restore-test",
                 "validate-design", "validate-design-v2", "dc")
        for name in names:
            with self.subTest(script=name):
                text = (SCRIPTS / f"{name}.ps1").read_text(encoding="utf-8-sig")
                self.assertIn("-not $env:QAP_MEM_WATCH", text)
                self.assertIn("'mem-watch.ps1') -Script $PSCommandPath", text)


if __name__ == "__main__":
    unittest.main()
