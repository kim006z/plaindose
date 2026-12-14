# PlainDose — Devpost write-up

**Tagline:** Read the label, not the fine print.

**Track:** Open Ended (AI for real problems)

**Video:** [demo](https://youtu.be/-gPRosFWQjk) (1:45) · **Live app:** https://kim006z.github.io/plaindose/ · **Code:** https://github.com/kim006z/plaindose

---

## What it does

PlainDose takes the text of an over-the-counter medicine label and turns it into two things a person can act on: a plan for the day, and a warning when the plan is dangerous.

Paste a label — or press one of the eight samples — and in under a second you get:

- **What to take and when**: "Take 2 caplets (1,000 mg in total) by mouth", four dose times laid onto your waking day on half-hour marks, the food/empty-stomach/bedtime note attached to each dose.
- **The ceiling nobody adds up**: a 500 mg pain reliever taken two at a time every six hours is 4,000 mg a day against a 3,000 mg daily limit. The app does that arithmetic and says it in one sentence.
- **What clashes with everything else**: add medicines to a list and it checks per-ingredient daily limits, the same active ingredient hidden in two products, 15 curated interaction pairs (bleeding, NSAID overlap, sedation load, serotonin, blood pressure, spacing), and a polypharmacy nudge — sorted by severity, ending in a status of `clear`, `check` or `stop`.
- **The question to ask**: every flag becomes the sentence to say at the pharmacy counter, with the real numbers in it.
- **A plainer version, in your language**: with a free Google AI Studio key, the plan is rewritten in English, Korean, Spanish, Vietnamese or Tagalog. The model receives the parsed numbers as structured data and is told not to change them; the offline summary stays on screen either way.

## How I built it

The whole product is one static page. No framework, no build step, no server, no account, and nothing you paste leaves the browser unless you press the AI button.

The engine is `src/engine.js`, four pure functions:

| Function | Job |
| --- | --- |
| `parseLabel()` | Finds every active ingredient in print order with its strength, the dose amount and unit, the frequency ("every 4 to 6 hours", "twice a day", "as needed", "at bedtime"), the printed daily maximum, timing, duration and warning block. A word that appears only in the warnings ("ask a doctor before use if you take aspirin") is not treated as an ingredient. |
| `buildSchedule()` | Lays doses onto the waking day, rounding to half-hour marks so the plan is followable, and attaches the timing note to each dose. |
| `checkPlan()` | Per-ingredient limits against a conservative OTC table, duplicate-ingredient detection across products, curated interaction pairs, spacing rules, sedation and blood-pressure load. |
| `plainSummary()` + `pharmacistQuestions()` | Short sentences, then the question to ask. |

The engine never throws. A label it cannot read comes back with `confidence: 'low'`, notes naming what was missing, and a prompt to ask a pharmacist instead of a guess.

**Testing.** `tests/test_core.js` runs the shipping `src/engine.js` — the same file the browser loads — through QuickJS via `tests/run_tests.py`. **95 assertions, 0 failures**, covering parsing (including combination products with three actives), scheduling, limits, every interaction rule, plain-language output and data sanity. GitHub Actions runs the same suite on every push, plus a check that the page references every asset.

## What is mine and what I used

Written for this hackathon: the parser, scheduler, safety rules and their data, the plain-language writer, the question writer, the UI, the print styles, the sample labels, the 95 tests, the CI workflow and the demo script. Files: `src/`, `tests/`, `data/`, `tools/`, `index.html`.

Tools: vanilla JavaScript/HTML/CSS; QuickJS (through the Python package) so the tests execute the browser engine without Node; GitHub Actions; the Gemini API for the optional translation step; Pillow and ffmpeg for the demo video.

## What I learned

- **The most dangerous line on a label is not a warning; it is the directions.** "Take 2 caplets every 6 hours" and "do not take more than 6 caplets in 24 hours" are both printed, and they do not agree. My first version happily reported both; the fix was to compute the daily total per ingredient and show the conflict instead of hiding it behind one number.
- **Combination products break naive parsing.** NyQuil carries acetaminophen, dextromethorphan and doxylamine. A parser that takes the first ingredient and the first "325 mg" reports a 1,300 mg ceiling for dextromethorphan. Supporting a list of ingredients per product, each with its own strength and limit, was the single biggest correctness win.
- **Words in the warnings are not ingredients.** The warfarin label says "ask a doctor before use if you take aspirin"; my first version invented an aspirin in the product and flagged the medicine against itself.
- **Accessibility is a layout decision.** Large type, one job per column, and a printable card matter more for the audience than any feature I could have added.

## What is next

Photo input (a camera shot of the box) with the same engine behind it; a sharable list link so a caregiver can check someone else's medicines; more languages; and a pharmacist-reviewed version of the limits table, because the version in this build is deliberately conservative but not clinical.
