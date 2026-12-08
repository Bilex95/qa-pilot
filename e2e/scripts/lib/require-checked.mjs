// A check that looked at nothing proves nothing (BL-086 gate fix): zero checked items ends the script with a FAIL line and exit 1, never PASS.
export function requireChecked(count, what) {
  if (count > 0) return;
  console.log(`FAIL: checked 0 ${what}, nothing was proved`);
  process.exit(1);
}
