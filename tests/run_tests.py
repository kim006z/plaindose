#!/usr/bin/env python3
"""Run the PlainDose engine suite without Node.

QuickJS evaluates the exact `src/engine.js` the browser loads, so the tests cover
the shipping code rather than a Python re-implementation of it.

    python3 tests/run_tests.py            # engine suite
    python3 tests/run_tests.py --json     # machine-readable report
"""
from __future__ import annotations

import json
import pathlib
import sys

try:
    import quickjs
except ImportError:  # pragma: no cover
    sys.exit("quickjs is not installed: pip install quickjs")

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENGINE = ROOT / "src" / "engine.js"
TESTS = ROOT / "tests" / "test_core.js"


def main(argv: list[str]) -> int:
    ctx = quickjs.Context()
    ctx.eval("var console = { log: function () {}, error: function () {}, warn: function () {} };")
    ctx.eval(ENGINE.read_text(encoding="utf-8"))
    ctx.eval(TESTS.read_text(encoding="utf-8"))
    report = json.loads(ctx.eval("JSON.stringify(globalThis.__plaindoseResults)"))

    if "--json" in argv:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        for row in report["results"]:
            if not row["ok"]:
                print(f"FAIL {row['name']}\n     {row.get('error', '')}")
        print(f"{report['passed']}/{report['total']} passed, {report['failed']} failed")
    return 0 if report["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
