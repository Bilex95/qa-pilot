// Fails when the installed e2e packages are not the ones e2e/package-lock.json pins (D-149). CI installs with `npm ci`, so a local
// node_modules that lags behind the lock file runs other rules than CI: axe-core 4.11 passed screens that 4.14 failed 80 times.
// Called by scripts/ci-flows.sh before a run and by scripts/gate-marker.sh before it records a browser check. Anything unreadable fails.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const e2e = join(root, 'e2e');
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));

const problems = [];
try {
  const manifest = read(join(e2e, 'package.json'));
  const locked = read(join(e2e, 'package-lock.json')).packages ?? {};
  const names = Object.keys(locked).filter((k) => k.startsWith('node_modules/'));
  if (!names.length) problems.push('e2e/package-lock.json pins no package');
  for (const [name, wanted] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
    const entry = locked[`node_modules/${name}`];
    // exact pins only are compared; a range is npm's to check
    if (!entry) problems.push(`${name}: in package.json but not in the lock file`);
    else if (/^\d/.test(wanted) && entry.version !== wanted) problems.push(`${name}: package.json says ${wanted}, lock file says ${entry.version}`);
  }
  for (const key of names) {
    const entry = locked[key];
    let installed = null;
    try { installed = read(join(e2e, key, 'package.json')).version; } catch { /* missing */ }
    // an optional package for another platform is legitimately absent
    if (installed === null && entry.optional) continue;
    if (installed !== entry.version) problems.push(`${key.slice('node_modules/'.length)}: installed ${installed ?? 'nothing'}, lock file ${entry.version}`);
  }
} catch (error) {
  problems.push(`cannot compare: ${error.message}`);
}

if (problems.length) {
  for (const p of problems) console.log(`STALE e2e dependency: ${p}`);
  console.log('FAIL: e2e/node_modules does not match e2e/package-lock.json. Run `npm ci` and `npx playwright install chromium` in e2e.');
  process.exitCode = 1;
} else {
  console.log('PASS: e2e/node_modules matches e2e/package-lock.json');
}
