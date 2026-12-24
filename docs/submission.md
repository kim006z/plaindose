# PlainDose — Devpost write-up

**Tagline:** Read the label, not the fine print.

**Track:** Open Ended (AI for real problems)

**Video:** [live screen recording](https://youtu.be/hul_S3zbmqs) (2:02) · **Live app:** https://kim006z.github.io/plaindose/ · **Code:** https://github.com/kim006z/plaindose

---

I have stood in a kitchen with two medicine boxes on the counter, trying to work out whether the cold medicine and the pain reliever were the same thing. Both boxes said acetaminophen in small print, and neither said what happens if you take them both. That is the moment PlainDose is for.

PlainDose is one static web page. You paste the directions and warnings from an over-the-counter box, or press one of eight sample labels that use real OTC wording, and it answers in three parts: what to take and when, the daily ceiling worked out from the directions, and a warning when a list of medicines adds up to something risky. Nothing you paste leaves the browser unless you press the AI button. The demo video is a screen recording of the live app at kim006z.github.io/plaindose, not a slide deck.

## Reading a label

"Take 2 caplets every 6 hours" sounds fine until you write it down. Four doses of 1,000 mg is 4,000 mg of acetaminophen in a day, and the same label prints a 3,000 mg daily limit a few lines below. PlainDose lays the doses onto your waking day on half-hour marks, attaches "take with food" or "on an empty stomach" to the dose it belongs to, and says the 4,000 against 3,000 gap in one sentence instead of leaving you to multiply.

The parser finds every active ingredient in print order with its strength, dose amount and unit, frequency ("every 4 to 6 hours", "twice a day", "as needed", "at bedtime"), the printed daily maximum, timing, duration and the warning block. A cold and flu capsule carries acetaminophen, dextromethorphan and doxylamine, so each ingredient is kept with its own strength and its own ceiling instead of one number for the whole box. The engine never throws: a label it cannot read comes back as low confidence, with notes naming what was missing and a prompt to ask a pharmacist rather than a guess.

## The cabinet check

Add medicines to the list and it compares them per active ingredient: daily totals against a conservative over-the-counter limit table, the same ingredient hiding in two products, fifteen curated interaction pairs (bleeding risk with blood thinners, NSAID overlap, sedation load, serotonin syndrome, blood pressure, medicines that need spacing), and a nudge to get a pharmacist review once five products are in the list.

Put the extra-strength pain reliever and a cold capsule together and the list says stop: 4,650 mg of acetaminophen a day against the same 3,000 mg limit, pick one product unless a pharmacist says otherwise. Add an antacid and a thyroid tablet and it tells you to keep them at least four hours apart, because calcium blocks levothyroxine. Flags are sorted by severity and end in one of three statuses: clear, check or stop. Every flag is also rewritten as the question to ask at the pharmacy counter, with the real numbers in it, so a warning you cannot interpret turns into a sentence you can read out loud.

## What was hard

The directions and the printed maximum disagree on real labels. My first version showed both numbers and let the reader reconcile them. The fix was to calculate the daily total per ingredient and make the conflict the headline flag instead of hiding it behind one line of text.

Combination products broke naive parsing. A parser that takes the first ingredient and the first strength reported a 1,300 mg ceiling for dextromethorphan on a nighttime cold capsule. Keeping a list of ingredients per product, each with its own strength and limit, was the biggest correctness win of the build.

A word in the warnings is not an ingredient. The blood thinner label says "ask a doctor before use if you take aspirin", and my first version invented an aspirin inside the product and flagged the medicine against itself. Ingredient detection now needs a printed strength next to the name.

Small doses were the last surprise. A 50 mcg thyroid tablet comes out at 0.05 mg, and my number formatter rounded that to 0.1 mg, doubling the daily total on screen. Sub-milligram values are now kept exact and shown in micrograms.

## Tests and the AI step

The tests run the same engine file the browser loads, inside QuickJS through a small Python runner, so what is tested is what ships. 99 assertions, 0 failures: parsing including three-active combination products, scheduling, limits, every interaction rule, plain-language output and the reference data. GitHub Actions runs the same suite on every push and checks that the page references every asset.

The AI step is optional and deliberately narrow. With a free Google AI Studio key, the plan is rewritten in English, Korean, Spanish, Vietnamese or Tagalog. The parsed numbers go to Gemini as structured data with an instruction not to change them, and the offline summary stays on the screen above it as the reference, because a translation that rounds 4,000 into 4 is worse than no translation. The rest of the app works with the network off.

## What it does not do yet

PlainDose is an information tool, not medical advice, and it says so on every screen. It reads text, not photos, and it does not know your kidney function, your prescriptions or your allergies. The limits are deliberately conservative adult over-the-counter limits; prescription medicines carry a note to follow the prescribed dose.

Next I want a camera shot of the box behind the same engine, a shareable list link so a caregiver can check someone else's medicines, more languages, and a pharmacist-reviewed version of the limits table.
