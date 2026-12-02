#!/usr/bin/env bash
# Prints one line per gate check: pass with its count, or "not run", and the commit it passed at (D-141). Issue reports quote this table;
# a check without a marker is "not run", never "done".   bash scripts/gate-report.sh
exec bash "$(dirname "$0")/gate-guard.sh" report
