/*
 * Engine test suite. Runs the shipping src/engine.js inside QuickJS (tests/run_tests.py),
 * so what is tested is exactly what the browser loads.
 */
(function () {
  'use strict';
  const PD = globalThis.PlainDose;
  const results = [];
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      results.push({ name, ok: true });
      passed += 1;
    } catch (err) {
      results.push({ name, ok: false, error: String(err && err.message ? err.message : err) });
      failed += 1;
    }
  }

  function eq(actual, expected, msg) {
    if (actual !== expected) throw new Error(`${msg || 'expected'}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  }
  function close(actual, expected, tol, msg) {
    if (Math.abs(actual - expected) > (tol || 0.01)) throw new Error(`${msg || 'close'}: got ${actual}, want ~${expected}`);
  }
  function ok(value, msg) {
    if (!value) throw new Error(msg || 'expected truthy');
  }
  function notOk(value, msg) {
    if (value) throw new Error(msg || 'expected falsy');
  }

  const TYLENOL = `Tylenol Extra Strength
Active ingredient: Acetaminophen 500 mg
Directions: take 2 tablets every 6 hours while symptoms last.
Do not take more than 6 tablets in 24 hours.
Warnings: Liver warning: this product contains acetaminophen.`;

  const ADVIL = `Advil Ibuprofen Tablets 200 mg
Directions: take 1 tablet every 4 to 6 hours with food.
Do not take more than 6 tablets in 24 hours.`;

  const BENADRYL = `Benadryl Allergy
Diphenhydramine HCl 25 mg
Directions: take 1 capsule every 4 to 6 hours as needed.
Warnings: May cause drowsiness. Do not drive.`;

  const CLARITIN = `Claritin 24 Hour
Loratadine 10 mg
Directions: take 1 tablet once daily.
Do not take more than 1 tablet in 24 hours.`;

  const CALCIUM = `Tums Antacid
Calcium carbonate 1000 mg
Directions: take 2 tablets as needed.
Do not take more than 8 tablets in 24 hours.`;

  const SYNTHROID = `Synthroid
Levothyroxine sodium 50 mcg
Directions: take 1 tablet once daily on an empty stomach, 30 minutes before breakfast.`;

  // ------------------------------------------------------------- parsing

  test('parses the product name from the first line', () => {
    eq(PD.parseLabel(TYLENOL).name, 'Tylenol Extra Strength');
  });

  test('finds acetaminophen from the generic name', () => {
    eq(PD.parseLabel(TYLENOL).ingredient, 'acetaminophen');
  });

  test('finds ibuprofen from the brand Advil', () => {
    eq(PD.parseLabel(ADVIL).ingredient, 'ibuprofen');
  });

  test('finds diphenhydramine from the brand Benadryl', () => {
    eq(PD.parseLabel(BENADRYL).ingredient, 'diphenhydramine');
  });

  test('reads strength in mg', () => {
    close(PD.parseLabel(TYLENOL).strength.mg, 500);
  });

  test('converts mcg strength to mg', () => {
    close(PD.parseLabel(SYNTHROID).strength.mg, 0.05, 0.0001);
  });

  test('reads the dose amount and unit', () => {
    const med = PD.parseLabel(TYLENOL);
    eq(med.dose.count, 2);
    eq(med.dose.unit, 'tablet');
  });

  test('reads a single-tablet dose', () => {
    eq(PD.parseLabel(ADVIL).dose.count, 1);
  });

  test('reads "every 6 hours" as four times a day', () => {
    close(PD.parseLabel(TYLENOL).frequency.perDay, 4);
  });

  test('averages an "every 4 to 6 hours" range', () => {
    close(PD.parseLabel(ADVIL).frequency.perDay, 4.8, 0.01);
  });

  test('reads "once daily" as one time a day', () => {
    eq(PD.parseLabel(CLARITIN).frequency.perDay, 1);
  });

  test('flags as-needed directions', () => {
    ok(PD.parseLabel(BENADRYL).frequency.asNeeded);
  });

  test('reads "at bedtime" as one dose a day', () => {
    const med = PD.parseLabel('NyQuil\nAcetaminophen 325 mg\nDirections: take 2 capsules at bedtime.');
    eq(med.frequency.perDay, 1);
    eq(med.confidence, 'high');
  });

  test('marks an as-needed medicine with no fixed per-day count', () => {
    eq(PD.parseLabel(BENADRYL).frequency.perDay, null);
  });

  test('reads a tablet maximum into mg', () => {
    close(PD.parseLabel(TYLENOL).maxDaily.mg, 3000);
  });

  test('reads an mg maximum directly', () => {
    eq(PD.parseLabel('Naproxen 220 mg\nDo not take more than 660 mg in 24 hours.').maxDaily.mg, 660);
  });

  test('marks a derived tablet maximum', () => {
    ok(PD.parseLabel(TYLENOL).maxDaily.derived);
  });

  test('detects with-food timing', () => {
    ok(PD.parseLabel(ADVIL).timing.withFood);
  });

  test('detects empty-stomach timing', () => {
    ok(PD.parseLabel(SYNTHROID).timing.emptyStomach);
  });

  test('does not report with-food and empty-stomach at once', () => {
    const med = PD.parseLabel('Take 1 tablet on an empty stomach with food.');
    ok(!(med.timing.withFood && med.timing.emptyStomach));
  });

  test('reads a duration in days', () => {
    eq(PD.parseLabel('Imodium 2 mg\nTake 2 tablets after each loose stool for up to 2 days.').duration.days, 2);
  });

  test('reads a duration in weeks', () => {
    eq(PD.parseLabel('Omeprazole 20 mg\nTake 1 capsule daily for 14 days.').duration.days, 14);
  });

  test('extracts the warning block', () => {
    ok(PD.parseLabel(TYLENOL).warnings.text.indexOf('Liver') >= 0);
  });

  test('flags a liver warning', () => {
    ok(PD.parseLabel(TYLENOL).warnings.flags.liver);
  });

  test('flags a drowsiness warning', () => {
    ok(PD.parseLabel(BENADRYL).warnings.flags.driving);
  });

  test('a liver-disease caution is not a liver warning', () => {
    const med = PD.parseLabel('Claritin 24 Hour\nLoratadine 10 mg\nDirections: take 1 tablet once daily.\nWarnings: Ask a doctor before use if you have liver or kidney disease.');
    notOk(med.warnings.flags.liver);
    notOk(PD.plainSummary(med).join(' ').toLowerCase().indexOf('harm the liver') >= 0);
  });

  test('computes mg per dose from strength times tablets', () => {
    close(PD.parseLabel(TYLENOL).perDoseMg, 1000);
  });

  test('keeps notes empty for a clean label', () => {
    eq(PD.parseLabel(CLARITIN).notes.length, 0);
  });

  test('reports high confidence for a clean label', () => {
    eq(PD.parseLabel(CLARITIN).confidence, 'high');
  });

  test('says so when no ingredient is found', () => {
    const med = PD.parseLabel('Mystery syrup\nTake 1 spoonful twice a day.');
    eq(med.ingredient, null);
    ok(med.notes.length > 0);
  });

  test('never throws on empty input', () => {
    const med = PD.parseLabel('');
    ok(!!med.name);
    eq(med.confidence, 'low');
  });

  test('never throws on undefined input', () => {
    eq(typeof PD.parseLabel(undefined).name, 'string');
  });

  test('assumes once a day when the frequency is missing', () => {
    const med = PD.parseLabel('Aspirin 325 mg\nChew 1 tablet.');
    eq(med.frequency.assumed, true);
    ok(med.notes.join(' ').indexOf('how often') >= 0);
  });

  // ------------------------------------------------------------- scheduling

  test('builds four doses across a waking day for every-6-hours', () => {
    const med = PD.parseLabel(TYLENOL);
    const sched = PD.buildSchedule(med, {});
    eq(sched.doses.length, 4);
  });

  test('starts the schedule at the wake time', () => {
    const med = PD.parseLabel(TYLENOL);
    const sched = PD.buildSchedule(med, { wake: '07:00', sleep: '21:00' });
    eq(sched.doses[0].label, '7:00 AM');
  });

  test('stops before the sleep time', () => {
    const med = PD.parseLabel(TYLENOL);
    const sched = PD.buildSchedule(med, { wake: '08:00', sleep: '18:00' });
    const last = sched.doses[sched.doses.length - 1].minutes;
    ok(last <= 18 * 60);
  });

  test('spreads a twice-a-day medicine morning and night', () => {
    const med = PD.parseLabel('Ibuprofen 200 mg\nTake 1 tablet twice a day.');
    const sched = PD.buildSchedule(med, { wake: '08:00', sleep: '22:00' });
    eq(sched.doses.length, 2);
    eq(sched.doses[0].label, '8:00 AM');
    eq(sched.doses[1].label, '10:00 PM');
  });

  test('gives one dose for a once-daily medicine', () => {
    const sched = PD.buildSchedule(PD.parseLabel(CLARITIN), {});
    eq(sched.doses.length, 1);
  });

  test('returns no fixed doses for as-needed medicine', () => {
    const sched = PD.buildSchedule(PD.parseLabel(BENADRYL), {});
    eq(sched.doses.length, 0);
    ok(sched.asNeeded);
  });

  test('adds a with-food note to each dose', () => {
    const sched = PD.buildSchedule(PD.parseLabel(ADVIL), {});
    eq(sched.doses[0].note, 'with food');
  });

  test('mentions the duration in the schedule notes', () => {
    const med = PD.parseLabel('Loperamide 2 mg\nTake 2 tablets after each loose stool for up to 2 days.');
    const sched = PD.buildSchedule(med, {});
    ok(sched.notes.join(' ').indexOf('2 days') >= 0);
  });

  test('formats midnight as 12 AM', () => {
    eq(PD.minutesToClock(0), '12:00 AM');
  });

  test('formats noon as 12 PM', () => {
    eq(PD.minutesToClock(720), '12:00 PM');
  });

  test('parses a clock string', () => {
    eq(PD.clockToMinutes('09:30'), 570);
  });

  // ------------------------------------------------------------- safety checks

  test('reports no flags for a single reasonable medicine', () => {
    const plan = PD.checkPlan([PD.parseLabel(CLARITIN)]);
    eq(plan.flags.length, 0);
    eq(plan.summary.status, 'clear');
  });

  test('flags a daily total over the acetaminophen limit', () => {
    const med = PD.parseLabel('PainAway\nAcetaminophen 500 mg\nTake 2 tablets 4 times a day.');
    const plan = PD.checkPlan([med]);
    eq(plan.flags[0].code, 'daily-limit');
  });

  test('marks a daily-limit flag as high severity', () => {
    const med = PD.parseLabel('PainAway\nAcetaminophen 500 mg\nTake 2 tablets 4 times a day.');
    eq(PD.checkPlan([med]).flags[0].severity, 'high');
  });

  test('the summary status becomes stop when a high flag exists', () => {
    const med = PD.parseLabel('PainAway\nAcetaminophen 500 mg\nTake 2 tablets 4 times a day.');
    eq(PD.checkPlan([med]).summary.status, 'stop');
  });

  test('a daily-limit flag against the label maximum is grammatical', () => {
    const med = PD.parseLabel('Benadryl Allergy 25 mg\nDiphenhydramine HCl 25 mg\nDirections: take 1 tablet every 4 to 6 hours as needed.\nDo not take more than 6 tablets in 24 hours.');
    const flag = PD.checkPlan([med]).flags.find((f) => f.code === 'daily-limit');
    ok(flag.detail.indexOf('6 tablets') >= 0);
    ok(flag.detail.indexOf('1 tablet ') >= 0);
    notOk(flag.detail.indexOf('1 tablets') >= 0);
    notOk(flag.detail.indexOf('6 tablet ') >= 0);
  });

  test('flags the same ingredient in two products', () => {
    const a = PD.parseLabel(TYLENOL, { name: 'Tylenol' });
    const b = PD.parseLabel('NyQuil\nAcetaminophen 650 mg\nTake 2 capsules at bedtime.', { name: 'NyQuil' });
    const plan = PD.checkPlan([a, b]);
    ok(plan.flags.some((f) => f.code === 'duplicate-ingredient'));
  });

  test('a duplicate-ingredient flag names both products', () => {
    const a = PD.parseLabel(TYLENOL, { name: 'Tylenol' });
    const b = PD.parseLabel('NyQuil\nAcetaminophen 650 mg\nTake 2 capsules at bedtime.', { name: 'NyQuil' });
    const flag = PD.checkPlan([a, b]).flags.find((f) => f.code === 'duplicate-ingredient');
    ok(flag.detail.indexOf('Tylenol') >= 0 && flag.detail.indexOf('NyQuil') >= 0);
  });

  test('flags warfarin with aspirin', () => {
    const a = PD.parseLabel('Coumadin\nWarfarin 5 mg\nTake 1 tablet once daily.');
    const b = PD.parseLabel('Aspirin 81 mg\nTake 1 tablet once daily.');
    const plan = PD.checkPlan([a, b]);
    ok(plan.flags.some((f) => f.code === 'bleeding'));
  });

  test('the bleeding flag is high severity', () => {
    const a = PD.parseLabel('Coumadin\nWarfarin 5 mg\nTake 1 tablet once daily.');
    const b = PD.parseLabel('Aspirin 81 mg\nTake 1 tablet once daily.');
    const flag = PD.checkPlan([a, b]).flags.find((f) => f.code === 'bleeding');
    eq(flag.severity, 'high');
  });

  test('flags ibuprofen with aspirin as a moderate NSAID overlap', () => {
    const plan = PD.checkPlan([PD.parseLabel(ADVIL), PD.parseLabel('Aspirin 81 mg\nTake 1 tablet daily.')]);
    const flag = plan.flags.find((f) => f.code === 'nsaid-duplicate');
    eq(flag.severity, 'moderate');
  });

  test('flags two sedating antihistamines', () => {
    const plan = PD.checkPlan([
      PD.parseLabel(BENADRYL),
      PD.parseLabel('Unisom\nDoxylamine 25 mg\nTake 1 tablet at bedtime.'),
    ]);
    ok(plan.flags.some((f) => f.code === 'sedation' || f.code === 'sedation-load'));
  });

  test('flags dextromethorphan with an SSRI', () => {
    const meds = [
      PD.parseLabel('Robitussin DM\nDextromethorphan 15 mg\nTake 2 teaspoons every 6 hours.'),
      PD.parseLabel('Zoloft\nSertraline 50 mg\nTake 1 tablet once daily.'),
    ];
    ok(PD.checkPlan(meds).flags.some((f) => f.code === 'serotonin'));
  });

  test('asks for spacing between calcium and levothyroxine', () => {
    const meds = [PD.parseLabel(CALCIUM), PD.parseLabel(SYNTHROID)];
    ok(PD.checkPlan(meds).flags.some((f) => f.code === 'spacing' || f.code === 'spacing-required'));
  });

  test('mentions four hours in the levothyroxine spacing advice', () => {
    const meds = [PD.parseLabel(CALCIUM), PD.parseLabel(SYNTHROID)];
    const flag = PD.checkPlan(meds).flags.find((f) => f.code === 'spacing-required');
    ok(flag.detail.indexOf('4 hours') >= 0);
  });

  test('notes a decongestant raises blood pressure', () => {
    const med = PD.parseLabel('Sudafed\nPseudoephedrine 30 mg\nTake 1 tablet every 6 hours.');
    ok(PD.checkPlan([med]).flags.some((f) => f.code === 'blood-pressure'));
  });

  test('flags five medicines as polypharmacy', () => {
    const meds = [
      PD.parseLabel(CLARITIN),
      PD.parseLabel('Famotidine 20 mg\nTake 1 tablet daily.'),
      PD.parseLabel('Imodium 2 mg\nTake 1 tablet after each loose stool.'),
      PD.parseLabel('Mucinex\nGuaifenesin 600 mg\nTake 1 tablet every 12 hours.'),
      PD.parseLabel('Aleve\nNaproxen 220 mg\nTake 1 tablet every 8 hours.'),
    ];
    ok(PD.checkPlan(meds).flags.some((f) => f.code === 'polypharmacy'));
  });

  test('sorts the highest severity flag first', () => {
    const meds = [PD.parseLabel(ADVIL), PD.parseLabel('Aspirin 81 mg\nTake 1 tablet daily.'), PD.parseLabel(BENADRYL)];
    const plan = PD.checkPlan(meds);
    ok(plan.flags.length > 0);
    const rank = { high: 3, moderate: 2, low: 1, info: 0 };
    for (let i = 1; i < plan.flags.length; i += 1) {
      ok(rank[plan.flags[i - 1].severity] >= rank[plan.flags[i].severity]);
    }
  });

  test('returns an empty plan for an empty list', () => {
    const plan = PD.checkPlan([]);
    eq(plan.flags.length, 0);
    eq(plan.summary.medicines, 0);
  });

  test('ignores null entries in the medicine list', () => {
    eq(PD.checkPlan([null, PD.parseLabel(CLARITIN)]).summary.medicines, 1);
  });

  test('counts flags by severity', () => {
    const plan = PD.checkPlan([PD.parseLabel(ADVIL), PD.parseLabel('Aspirin 81 mg\nTake 1 tablet daily.')]);
    ok(plan.summary.moderate >= 1);
  });

  // ------------------------------------------------------------- plain language

  test('writes a first sentence with amount and strength', () => {
    const s = PD.plainSummary(PD.parseLabel(TYLENOL));
    eq(s[0], 'Take 2 tablets (1,000 mg in total) by mouth.');
  });

  test('states the daily total in the summary', () => {
    const s = PD.plainSummary(PD.parseLabel(TYLENOL)).join(' ');
    ok(s.indexOf('4,000 mg') >= 0);
  });

  test('states the daily limit in the summary', () => {
    const s = PD.plainSummary(PD.parseLabel(TYLENOL)).join(' ');
    ok(s.indexOf('3,000 mg') >= 0);
  });

  test('mentions food when the label does', () => {
    const s = PD.plainSummary(PD.parseLabel(ADVIL)).join(' ');
    ok(s.indexOf('with food') >= 0);
  });

  test('mentions an empty stomach when the label does', () => {
    const s = PD.plainSummary(PD.parseLabel(SYNTHROID)).join(' ');
    ok(s.indexOf('empty stomach') >= 0);
  });

  test('says the medicine is as needed', () => {
    const s = PD.plainSummary(PD.parseLabel(BENADRYL)).join(' ');
    ok(s.indexOf('only when you need it') >= 0);
  });

  test('an as-needed medicine quotes the printed 24-hour maximum', () => {
    const s = PD.plainSummary(PD.parseLabel(CALCIUM)).join(' ');
    ok(s.indexOf('8,000 mg') >= 0);
  });

  test('keeps a microgram dose exact in the daily total', () => {
    const s = PD.plainSummary(PD.parseLabel(SYNTHROID)).join(' ');
    ok(s.indexOf('50 mcg') >= 0);
    notOk(s.indexOf('0.1 mg') >= 0);
  });

  test('warns about the liver in plain words', () => {
    const s = PD.plainSummary(PD.parseLabel(TYLENOL)).join(' ');
    ok(s.indexOf('liver') >= 0);
  });

  test('warns about drowsiness in plain words', () => {
    const s = PD.plainSummary(PD.parseLabel(BENADRYL)).join(' ');
    ok(s.toLowerCase().indexOf('drowsy') >= 0);
  });

  test('says once a day for a daily medicine', () => {
    const s = PD.plainSummary(PD.parseLabel(CLARITIN)).join(' ');
    ok(s.indexOf('once a day') >= 0);
  });

  test('always returns at least two sentences', () => {
    ok(PD.plainSummary(PD.parseLabel('')).length >= 2);
  });

  // ------------------------------------------------------------- pharmacist questions

  test('turns a shared flag into a pharmacist question', () => {
    const meds = [
      PD.parseLabel('Coumadin\nWarfarin 5 mg\nTake 1 tablet once daily.'),
      PD.parseLabel('Aspirin 81 mg\nTake 1 tablet daily.'),
    ];
    const plan = PD.checkPlan(meds);
    const qs = PD.pharmacistQuestions(meds[1], plan);
    ok(qs.some((q) => q.toLowerCase().indexOf('bleeding') >= 0));
  });

  test('offers a default question when nothing is flagged', () => {
    const med = PD.parseLabel(CLARITIN);
    const plan = PD.checkPlan([med]);
    eq(PD.pharmacistQuestions(med, plan)[0], 'Does this fit with everything else I take?');
  });

  test('caps the question list at four', () => {
    const meds = [
      PD.parseLabel('Coumadin\nWarfarin 5 mg\nTake 1 tablet once daily.'),
      PD.parseLabel('Aspirin 81 mg\nTake 1 tablet daily.'),
      PD.parseLabel(ADVIL),
      PD.parseLabel(BENADRYL),
    ];
    const plan = PD.checkPlan(meds);
    ok(PD.pharmacistQuestions(meds[2], plan).length <= 4);
  });

  // ------------------------------------------------------------- data sanity

  test('every ingredient has a daily limit', () => {
    Object.entries(PD.INGREDIENTS).forEach(([key, info]) => {
      ok(typeof info.maxDailyMg === 'number' && info.maxDailyMg > 0, `missing limit for ${key}`);
    });
  });

  test('every interaction names two known ingredients', () => {
    PD.INTERACTIONS.forEach((rule) => {
      ok(PD.INGREDIENTS[rule.pair[0]], `unknown ${rule.pair[0]}`);
      ok(PD.INGREDIENTS[rule.pair[1]], `unknown ${rule.pair[1]}`);
    });
  });

  test('every interaction has a severity and a detail', () => {
    PD.INTERACTIONS.forEach((rule) => {
      ok(['high', 'moderate', 'low'].indexOf(rule.severity) >= 0);
      ok(rule.detail.length > 30);
    });
  });

  test('limits are at or below the label maximum for single products', () => {
    close(PD.limitFor(PD.parseLabel(TYLENOL)), 3000);
  });


  // ------------------------------------------------------------- combination products

  const NYQUIL = `Vicks NyQuil Cold & Flu
Active ingredients (in each capsule): Acetaminophen 325 mg, Dextromethorphan HBr 15 mg, Doxylamine succinate 6.25 mg
Directions: take 2 capsules at bedtime. Do not take more than 4 capsules in 24 hours.
Warnings: Do not use with any other product containing acetaminophen. May cause drowsiness.`;

  test('reads all three active ingredients of a combination product', () => {
    const med = PD.parseLabel(NYQUIL);
    eq(med.ingredients.length, 3);
  });

  test('keeps the printed order of the ingredients', () => {
    const med = PD.parseLabel(NYQUIL);
    eq(med.ingredients.map((i) => i.key).join(','), 'acetaminophen,dextromethorphan,doxylamine');
  });

  test('reads each ingredient strength separately', () => {
    const med = PD.parseLabel(NYQUIL);
    const map = Object.fromEntries(med.ingredients.map((i) => [i.key, i.mg]));
    close(map.acetaminophen, 325);
    close(map.dextromethorphan, 15);
    close(map.doxylamine, 6.25, 0.001);
  });

  test('multiplies every ingredient by the dose count', () => {
    const med = PD.parseLabel(NYQUIL);
    const map = Object.fromEntries(med.ingredients.map((i) => [i.key, i.perDoseMg]));
    close(map.acetaminophen, 650);
    close(map.dextromethorphan, 30);
  });

  test('lists the combination strengths for the UI', () => {
    ok(PD.parseLabel(NYQUIL).ingredientSummary.indexOf('Acetaminophen') >= 0);
  });

  test('names every ingredient in the plain summary', () => {
    const text = PD.plainSummary(PD.parseLabel(NYQUIL)).join(' ');
    ok(text.indexOf('acetaminophen') >= 0 && text.indexOf('doxylamine') >= 0);
  });

  test('says "each dose carries" for a combination product', () => {
    const text = PD.plainSummary(PD.parseLabel(NYQUIL)).join(' ');
    ok(text.indexOf('Each dose carries') >= 0);
  });

  test('flags a combination product added to a product with the same ingredient', () => {
    const meds = [PD.parseLabel(TYLENOL, { name: 'Tylenol' }), PD.parseLabel(NYQUIL, { name: 'NyQuil' })];
    const plan = PD.checkPlan(meds);
    ok(plan.flags.some((f) => f.code === 'duplicate-ingredient'));
  });

  test('the duplicate flag for a combination names the shared ingredient', () => {
    const meds = [PD.parseLabel(TYLENOL, { name: 'Tylenol' }), PD.parseLabel(NYQUIL, { name: 'NyQuil' })];
    const flag = PD.checkPlan(meds).flags.find((f) => f.code === 'duplicate-ingredient');
    ok(flag.title.indexOf('Acetaminophen') >= 0);
  });

  test('adds the two products mg for the shared ingredient', () => {
    const meds = [PD.parseLabel(TYLENOL, { name: 'Tylenol' }), PD.parseLabel(NYQUIL, { name: 'NyQuil' })];
    const flag = PD.checkPlan(meds).flags.find((f) => f.code === 'duplicate-ingredient');
    ok(flag.detail.indexOf('4,650 mg') >= 0);
  });

  test('flags the sedation load of a nighttime cold medicine with an antihistamine', () => {
    const meds = [PD.parseLabel(NYQUIL), PD.parseLabel(BENADRYL)];
    ok(PD.checkPlan(meds).flags.some((f) => f.code === 'sedation-load'));
  });

  test('warns about drowsiness for a combination with doxylamine', () => {
    ok(PD.plainSummary(PD.parseLabel(NYQUIL)).join(' ').toLowerCase().indexOf('drowsy') >= 0);
  });

  test('reports each ingredient limit on a combination product', () => {
    const text = PD.plainSummary(PD.parseLabel(NYQUIL)).join(' ');
    ok(text.indexOf('3,000 mg') >= 0);
  });

  test('does not treat a word in the warnings as an active ingredient', () => {
    const med = PD.parseLabel('Coumadin (Warfarin Sodium) 5 mg\nDirections: take 1 tablet once daily.\nWarnings: Ask a doctor before use if you take aspirin or an NSAID.');
    eq(med.ingredients.length, 1);
    eq(med.ingredients[0].key, 'warfarin');
  });

  test('a lone blood thinner is not flagged against itself', () => {
    const med = PD.parseLabel('Coumadin (Warfarin Sodium) 5 mg\nDirections: take 1 tablet once daily.\nWarnings: Ask a doctor before use if you take aspirin or an NSAID.');
    notOk(PD.checkPlan([med]).flags.some((f) => f.code === 'bleeding'));
  });

  test('still finds aspirin when it is printed with a strength', () => {
    const med = PD.parseLabel('Bayer Aspirin 81 mg\nTake 1 tablet daily.');
    eq(med.ingredients[0].key, 'aspirin');
    close(med.ingredients[0].mg, 81);
  });

  globalThis.__plaindoseResults = { results, passed, failed, total: passed + failed };
})();
