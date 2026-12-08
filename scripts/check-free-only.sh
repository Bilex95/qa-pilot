#!/usr/bin/env sh
# Free only guard (REQ-215, D-100): fails when a dependency file or an import names a paid service SDK.
# Run from anywhere: sh scripts/check-free-only.sh. CI runs it in the secret scan job.
cd "$(dirname "$0")/.." || exit 1
NAMES='stripe|sendgrid|twilio|braintree|mailgun|postmark|paddle|lemonsqueezy|razorpay|adyen|paypal'
status=0

# Dependency files: a package name at the start of a line or as a quoted key
if grep -rniE "^[[:space:]]*(\"?)(@?[a-z0-9_.-]*/)?($NAMES)[a-z0-9_.-]*(\"?)[[:space:]]*(==|>=|~=|<=|:|=|\$)" \
  backend/requirements.txt backend/requirements-dev.txt backend/pyproject.toml frontend/package.json e2e/package.json 2>/dev/null; then
  echo "FAIL: a paid service package is listed above (REQ-215, docs/FREE_SERVICES.md)" >&2
  status=1
fi

# Source files: import, from and require lines only (prose and copy may say the word)
if grep -rniE "^[[:space:]]*(import|from)[[:space:]].*($NAMES)|require\(['\"].*($NAMES)" \
  --include='*.py' --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' \
  backend/app frontend/src e2e/scripts e2e/tests 2>/dev/null; then
  echo "FAIL: a paid service SDK is imported above (REQ-215, docs/FREE_SERVICES.md)" >&2
  status=1
fi

[ "$status" -eq 0 ] && echo "PASS: no paid service SDK in dependencies or imports"
exit "$status"
