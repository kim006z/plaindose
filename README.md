# PlainDose

**Read the label, not the fine print.**

PlainDose turns an over-the-counter medicine label into a plan a person can actually follow: how much at one time, when in the day, what the daily ceiling is — and what clashes with everything else in the medicine cabinet.

It runs entirely in the browser. No account, no server, no tracking.

- Live app: https://kim006z.github.io/plaindose/
- Demo video: https://youtu.be/hul_S3zbmqs (screen recording of the live app)
- Built for **SLAY HACKS 2026** (Open Ended, Machine Learning/AI)

---

## Why

The directions on a box are written for a pharmacist, not for the person taking the tablets. Three things go wrong often:

1. **The daily ceiling is invisible.** "Take 2 caplets every 6 hours" is four doses — 2,000 mg of acetaminophen with one product. Add a nighttime cold medicine with the same ingredient and the day lands above the 3,000 mg limit without anyone noticing.
2. **The same ingredient hides under a brand name.** Tylenol and NyQuil are the same drug to the label parser, two different boxes to a shopper.
3. **"Every 4 to 6 hours as needed" has no plan.** People take it when it hurts, not when the gap says they can.

PlainDose reads the words on the package, computes the arithmetic, and says the result in short sentences.

## What it does

| Step | What happens |
| --- | --- |
| **Read** | `parseLabel()` pulls the active ingredient (2,700+ brand and generic aliases), strength in mg, dose amount and unit, frequency ("every 4 to 6 hours", "twice a day", "as needed"), daily maximum, food/empty-stomach/bedtime timing, duration, and the warning block. |
| **Plan** | `buildSchedule()` lays the doses onto the person's waking day on half-hour marks and attaches the timing note to each dose. |
| **Check** | `checkPlan()` compares the medicine with the rest of the list: daily limit exceeded, the same ingredient in two products, 15 curated interaction pairs (bleeding, NSAID overlap, sedation load, serotonin, blood pressure, spacing), and a polypharmacy nudge. Flags are sorted by severity. |
| **Say it** | `plainSummary()` writes four to eight short sentences, and `pharmacistQuestions()` turns every flag into the exact question to ask at the counter. |
| **Explain (AI)** | Optional: a free Google AI Studio key rewrites the plan in the reader's language (English, Korean, Spanish, Vietnamese, Tagalog) through Gemini. Numbers are passed in as structured data so the model cannot change a dose. |

Everything except the optional AI step works with the network switched off.

## Quick start

```bash
git clone https://github.com/kim006z/plaindose.git
cd plaindose
python3 -m http.server 8000      # any static server
# open http://localhost:8000
```

Tests (they evaluate the shipping `src/engine.js` inside QuickJS, so no Node needed):

```bash
pip install quickjs
python3 tests/run_tests.py
```

`99/99 passed, 0 failed.`

## How the checking works

- `INGREDIENTS` — 20 ingredients with a conservative over-the-counter daily limit, side effects that matter (sedating, raises blood pressure, binds other medicines), and the brand names each one hides behind.
- `INTERACTIONS` — 15 pairs, each with a severity, a plain title and one sentence of what happens.
- `SPACING` — medicines that must be separated by hours rather than forbidden (levothyroxine and calcium, 4 hours).
- Flags come back as `high` / `moderate` / `low` / `info`; the plan status is `stop`, `check` or `clear`.

The engine never throws. A label it cannot read comes back with `confidence: 'low'`, the notes saying what was missing, and a prompt to ask a pharmacist rather than a guess.

## Limits, stated plainly

- It reads text. It cannot read a photo, and it does not know your kidney function, your prescriptions or your allergies.
- The limits are over-the-counter adult limits; prescription drugs in the list carry the prescribed-dose note instead.
- It is an information tool. It is not medical advice, and it says so in the footer.

## What I wrote and what I used

Written by me for this hackathon: the parser, the scheduler, the safety rules and their data, the plain-language writer, the UI, the test suite, the CI workflow and the demo script (all files in `src/`, `tests/`, `tools/`, `data/`).

Tools used: vanilla JavaScript, HTML and CSS with no framework and no build step; QuickJS through the `quickjs` Python package to run the same engine file in the test runner; GitHub Actions for CI; the Gemini API (free Google AI Studio key) for the optional explanation step; Playwright (Chromium) and ffmpeg for the demo screen recording.

## Layout

```
index.html            the app
src/engine.js         parsing, scheduling, safety checks, plain language (the tested core)
src/app.js            UI wiring
src/style.css         styling, print styles
data/samples.js       eight real-world sample labels
tests/test_core.js    99 tests against src/engine.js
tests/run_tests.py    runner (QuickJS)
tools/record_live_demo.py  records the live app in Chromium for the demo video
docs/submission.md    the Devpost write-up
```

## Licence

MIT. See `LICENSE`.
