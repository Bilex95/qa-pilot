// Runs the REAL layout audit or the REAL axe rule set on one static HTML file, with the same result lines and exit code as the gate checks.
// It exists for the negative tests (scripts/tests/test_negative_checks.py): a fixture with a known fault must exit 1, print FAIL and leave
// no gate marker; a clean fixture exits 0 and prints PASS with a count (so the detector is not simply always failing).
//   node scripts/check-fixture.mjs layout <file.html> [--width 390]
//   node scripts/check-fixture.mjs axe <file.html>
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { audit, scrollBoxes, SIDEWAYS_BY_DESIGN } from './lib/layout-audit.mjs';
import { axeViolations } from './lib/axe-scan.mjs';

const [kind, file] = process.argv.slice(2);
const wi = process.argv.indexOf('--width');
const width = wi > -1 ? Number(process.argv[wi + 1]) : 390;
if (!['layout', 'axe'].includes(kind) || !file) { console.error('usage: check-fixture.mjs layout|axe <file.html> [--width N]'); process.exit(2); }

const browser = await chromium.launch();
let code = 0;
try {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.evaluate(() => document.fonts.ready);
  if (kind === 'layout') {
    const problems = await page.evaluate(audit, { checkTargets: width <= 1024, popupSelector: null, margin: 4 });
    // the general scroll box check (BL-085, D-155), the same function and exception list as check-app-layout.mjs
    const boxes = await page.evaluate(scrollBoxes, { exceptions: SIDEWAYS_BY_DESIGN });
    problems.push(...boxes.problems);
    console.log(`Checked 1 screen and popup states at ${width}`);
    console.log(`Scroll boxes: ${boxes.checked} measured, ${boxes.skipped} left out`);
    // --need-scroll-boxes: a page that must hold a table; finding none proves nothing (D-152), so it fails instead of passing
    if (process.argv.includes('--need-scroll-boxes') && boxes.checked === 0) {
      console.log('FAIL: checked 0 sideways scroll boxes, nothing was proved');
      process.exit(1);
    }
    if (problems.length) {
      console.log(`FAIL: ${problems.length} problem(s)`);
      for (const p of problems) console.log(`  - ${p}`);
      code = 1;
    } else console.log('PASS: nothing outside the screen, no popup cut off, no clipped or tiny text, 44 px targets on touch widths');
  } else {
    const found = await axeViolations(page);
    if (found.length) {
      for (const v of found) console.log(`FAIL ${v.id} (${v.impact}) ${v.help}`);
      console.log(`FAIL: ${found.length} violation(s) in 1 scans`);
      code = 1;
    } else console.log('PASS: no axe violations (WCAG 2.0 and 2.1 A and AA) in 1 scans: fixture');
  }
} finally {
  await browser.close();
}
process.exit(code);
