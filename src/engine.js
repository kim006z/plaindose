/*
 * PlainDose engine — turns an over-the-counter medicine label into a plain-language
 * plan, and checks a list of medicines against each other.
 *
 * Everything here is a pure function: the browser UI and the test runner use the
 * exact same code. No network, no storage, no DOM.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- reference data

  // Active ingredient -> known synonyms on labels and brand names.
  const INGREDIENTS = {
    acetaminophen: {
      label: 'Acetaminophen (paracetamol)',
      class: 'pain reliever / fever reducer',
      maxDailyMg: 3000,
      maxDailyNote: '3,000 mg a day from all products combined',
      sedating: false,
      brands: ['tylenol', 'panadol', 'calpol', 'tempra', 'acetaminophen', 'paracetamol', '파라세타몰', '아세트아미노펜', '타이레놀'],
    },
    ibuprofen: {
      label: 'Ibuprofen',
      class: 'non-steroidal anti-inflammatory (NSAID)',
      maxDailyMg: 1200,
      maxDailyNote: '1,200 mg a day without a doctor',
      sedating: false,
      brands: ['advil', 'motrin', 'nurofen', 'brufen', 'ibuprofen', '이부프로펜', '부루펜'],
    },
    naproxen: {
      label: 'Naproxen sodium',
      class: 'non-steroidal anti-inflammatory (NSAID)',
      maxDailyMg: 660,
      maxDailyNote: '660 mg a day without a doctor',
      sedating: false,
      brands: ['aleve', 'naproxen', 'naprosyn', '나프록센'],
    },
    aspirin: {
      label: 'Aspirin (acetylsalicylic acid)',
      class: 'NSAID / blood thinner',
      maxDailyMg: 4000,
      maxDailyNote: '4,000 mg a day',
      sedating: false,
      brands: ['aspirin', 'acetylsalicylic', 'bayer', 'ecotrin', '아스피린'],
    },
    diphenhydramine: {
      label: 'Diphenhydramine',
      class: 'antihistamine (sedating)',
      maxDailyMg: 50,
      maxDailyNote: '50 mg a day',
      sedating: true,
      brands: ['diphenhydramine', 'benadryl', 'nytol', '디펜히드라민', '베나드릴'],
    },
    doxylamine: {
      label: 'Doxylamine',
      class: 'antihistamine (sedating)',
      maxDailyMg: 25,
      maxDailyNote: '25 mg a day',
      sedating: true,
      brands: ['doxylamine', 'unisom', '독실아민'],
    },
    cetirizine: {
      label: 'Cetirizine',
      class: 'antihistamine (non-drowsy)',
      maxDailyMg: 10,
      maxDailyNote: '10 mg a day',
      sedating: false,
      brands: ['cetirizine', 'zyrtec', 'reactine', '세티리진', '지르텍'],
    },
    loratadine: {
      label: 'Loratadine',
      class: 'antihistamine (non-drowsy)',
      maxDailyMg: 10,
      maxDailyNote: '10 mg a day',
      sedating: false,
      brands: ['loratadine', 'claritin', 'clarityn', '로라타딘', '클라리틴'],
    },
    fexofenadine: {
      label: 'Fexofenadine',
      class: 'antihistamine (non-drowsy)',
      maxDailyMg: 180,
      maxDailyNote: '180 mg a day',
      sedating: false,
      brands: ['fexofenadine', 'allegra', '펙소페나딘'],
    },
    pseudoephedrine: {
      label: 'Pseudoephedrine',
      class: 'nasal decongestant',
      maxDailyMg: 240,
      maxDailyNote: '240 mg a day',
      sedating: false,
      raisesBloodPressure: true,
      brands: ['pseudoephedrine', 'sudafed', '슈도에페드린', '슈다페드'],
    },
    phenylephrine: {
      label: 'Phenylephrine',
      class: 'nasal decongestant',
      maxDailyMg: 60,
      maxDailyNote: '60 mg a day',
      sedating: false,
      raisesBloodPressure: true,
      brands: ['phenylephrine', '페닐레프린'],
    },
    dextromethorphan: {
      label: 'Dextromethorphan',
      class: 'cough suppressant',
      maxDailyMg: 120,
      maxDailyNote: '120 mg a day',
      sedating: false,
      brands: ['dextromethorphan', 'dxm', 'robitussin', '덱스트로메토르판'],
    },
    guaifenesin: {
      label: 'Guaifenesin',
      class: 'expectorant',
      maxDailyMg: 2400,
      maxDailyNote: '2,400 mg a day',
      sedating: false,
      brands: ['guaifenesin', 'mucinex', 'guaifenesin', '구아이페네신'],
    },
    loperamide: {
      label: 'Loperamide',
      class: 'anti-diarrheal',
      maxDailyMg: 8,
      maxDailyNote: '8 mg a day without a doctor',
      sedating: false,
      brands: ['loperamide', 'imodium', '로페라마이드'],
    },
    famotidine: {
      label: 'Famotidine',
      class: 'acid reducer',
      maxDailyMg: 40,
      maxDailyNote: '40 mg a day',
      sedating: false,
      brands: ['famotidine', 'pepcid', '파모티딘'],
    },
    omeprazole: {
      label: 'Omeprazole',
      class: 'acid reducer (PPI)',
      maxDailyMg: 20,
      maxDailyNote: '20 mg a day for 14 days',
      sedating: false,
      brands: ['omeprazole', 'prilosec', '오메프라졸'],
    },
    calcium_carbonate: {
      label: 'Calcium carbonate (antacid)',
      class: 'antacid / calcium',
      maxDailyMg: 8000,
      maxDailyNote: '8,000 mg a day',
      sedating: false,
      bindsOtherMeds: true,
      brands: ['calcium carbonate', 'tums', 'rolaids', '탄산칼슘'],
    },
    levothyroxine: {
      label: 'Levothyroxine',
      class: 'thyroid hormone',
      maxDailyMg: 0.3,
      maxDailyNote: 'prescribed dose only',
      sedating: false,
      brands: ['levothyroxine', 'synthroid', '레보티록신'],
    },
    warfarin: {
      label: 'Warfarin',
      class: 'blood thinner',
      maxDailyMg: 15,
      maxDailyNote: 'prescribed dose only',
      sedating: false,
      brands: ['warfarin', 'coumadin', '와파린'],
    },
    sertraline: {
      label: 'Sertraline (SSRI)',
      class: 'antidepressant',
      maxDailyMg: 200,
      maxDailyNote: 'prescribed dose only',
      sedating: false,
      brands: ['sertraline', 'zoloft', '설트랄린'],
    },
  };

  const UNIT_TO_MG = { mg: 1, g: 1000, mcg: 0.001, ug: 0.001 };

  // Pairs that should not be taken together without a pharmacist or doctor.
  const INTERACTIONS = [
    {
      pair: ['warfarin', 'aspirin'], severity: 'high', code: 'bleeding',
      title: 'Blood thinner + aspirin',
      detail: 'Both thin the blood. Together they raise the risk of serious bleeding. Ask a pharmacist before using aspirin with warfarin.',
    },
    {
      pair: ['warfarin', 'ibuprofen'], severity: 'high', code: 'bleeding',
      title: 'Blood thinner + ibuprofen',
      detail: 'Ibuprofen raises the bleeding risk of warfarin and irritates the stomach. Use acetaminophen for pain instead unless a doctor says otherwise.',
    },
    {
      pair: ['warfarin', 'naproxen'], severity: 'high', code: 'bleeding',
      title: 'Blood thinner + naproxen',
      detail: 'Naproxen raises the bleeding risk of warfarin and irritates the stomach.',
    },
    {
      pair: ['aspirin', 'ibuprofen'], severity: 'moderate', code: 'nsaid-duplicate',
      title: 'Two NSAID pain relievers',
      detail: 'Ibuprofen can cancel the heart benefit of low-dose aspirin and doubles the stomach-irritation risk. Take them at least 2 hours apart only if a doctor agrees.',
    },
    {
      pair: ['aspirin', 'naproxen'], severity: 'moderate', code: 'nsaid-duplicate',
      title: 'Two NSAID pain relievers',
      detail: 'Two NSAIDs together raise stomach bleeding risk without adding pain relief.',
    },
    {
      pair: ['ibuprofen', 'naproxen'], severity: 'moderate', code: 'nsaid-duplicate',
      title: 'Two NSAID pain relievers',
      detail: 'Do not combine two NSAIDs. Pick one.',
    },
    {
      pair: ['diphenhydramine', 'doxylamine'], severity: 'high', code: 'sedation',
      title: 'Two sedating antihistamines',
      detail: 'Both make you drowsy and dry. Together they raise the chance of confusion, falls and next-day grogginess.',
    },
    {
      pair: ['diphenhydramine', 'dextromethorphan'], severity: 'moderate', code: 'sedation',
      title: 'Sedating cold medicine',
      detail: 'This combination can cause strong drowsiness and slowed thinking. Do not drive.',
    },
    {
      pair: ['dextromethorphan', 'sertraline'], severity: 'high', code: 'serotonin',
      title: 'Cough suppressant + SSRI',
      detail: 'Dextromethorphan with an SSRI can cause serotonin syndrome (agitation, sweating, tremor, fast heartbeat). Ask a pharmacist for a different cough medicine.',
    },
    {
      pair: ['pseudoephedrine', 'sertraline'], severity: 'moderate', code: 'blood-pressure',
      title: 'Decongestant + SSRI',
      detail: 'Decongestants can raise blood pressure and heart rate. Check with a pharmacist if you take a daily antidepressant.',
    },
    {
      pair: ['ibuprofen', 'sertraline'], severity: 'moderate', code: 'gi-bleeding',
      title: 'NSAID + SSRI',
      detail: 'SSRIs with ibuprofen or naproxen raise the risk of stomach bleeding. Watch for stomach pain or black stools.',
    },
    {
      pair: ['aspirin', 'sertraline'], severity: 'moderate', code: 'gi-bleeding',
      title: 'Aspirin + SSRI',
      detail: 'This pair raises stomach bleeding risk. Report stomach pain or black stools to a doctor.',
    },
    {
      pair: ['calcium_carbonate', 'levothyroxine'], severity: 'moderate', code: 'spacing',
      title: 'Antacid + thyroid tablet',
      detail: 'Calcium blocks thyroid tablets. Take levothyroxine at least 4 hours away from calcium or antacids.',
    },
    {
      pair: ['calcium_carbonate', 'ibuprofen'], severity: 'low', code: 'spacing',
      title: 'Antacid + pain reliever',
      detail: 'Antacids can slow how fast ibuprofen starts working. Space them by about 2 hours if you need both.',
    },
    {
      pair: ['famotidine', 'calcium_carbonate'], severity: 'low', code: 'duplicate-effect',
      title: 'Two acid reducers',
      detail: 'Both lower stomach acid. You usually only need one; ask a pharmacist which to take.',
    },
  ];

  // Medicines that must be spaced from binding agents (calcium, iron, antacids).
  const SPACING = [
    { ingredient: 'levothyroxine', with: ['calcium_carbonate'], hours: 4 },
  ];

  // ---------------------------------------------------------------- text helpers

  function normalise(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[ \t]+/g, ' ');
  }

  const NUMBER_WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5,
    'a half': 0.5, single: 1,
  };

  function toNumber(token) {
    if (token == null) return null;
    const t = String(token).trim().toLowerCase();
    if (NUMBER_WORDS[t] != null) return NUMBER_WORDS[t];
    const n = parseFloat(t.replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  function firstMatch(text, regexes) {
    for (const re of regexes) {
      const m = text.match(re);
      if (m) return m;
    }
    return null;
  }

  // ---------------------------------------------------------------- parsing

  const DOSE_UNITS = 'tablet|capsule|caplet|softgel|gelcap|pill|chewable|sachet|piece|puff|spray|drop|teaspoon|tsp|ml';

  function detectIngredient(text) {
    const lower = text.toLowerCase();
    let best = null;
    for (const [key, info] of Object.entries(INGREDIENTS)) {
      for (const alias of info.brands) {
        const needle = alias.toLowerCase();
        if (!lower.includes(needle)) continue;
        const weight = needle.length + (needle === key.replace(/_/g, ' ') ? 4 : 0);
        if (!best || weight > best.weight) best = { key, weight, alias };
      }
    }
    if (best) return best.key;
    // fall back to a loose guess from the ingredient class wording
    if (/nsaid|anti-inflammatory/.test(lower)) return 'ibuprofen';
    if (/antihistamine/.test(lower)) return 'diphenhydramine';
    return null;
  }

  /**
   * Every active ingredient on the label, in the order it is printed, with the
   * strength printed next to it. Combination products (cold and flu capsules)
   * carry three or four; the parser has to see all of them.
   */
  function findIngredients(text) {
    const lower = text.toLowerCase();
    const hits = [];
    Object.entries(INGREDIENTS).forEach(([key, info]) => {
      info.brands.forEach((alias) => {
        const needle = alias.toLowerCase();
        let from = 0;
        while (true) {
          const at = lower.indexOf(needle, from);
          if (at === -1) break;
          from = at + needle.length;
          const before = lower.slice(Math.max(0, at - 1), at);
          if (before && /[a-z]/.test(before)) continue; // inside another word
          const window = text.slice(at + needle.length, at + needle.length + 48);
          const m = window.match(/(\d+(?:[.,]\d+)?)\s*(mg|mcg|ug|g)\b/i);
          const existing = hits.find((h) => h.key === key && Math.abs(h.index - at) < 3);
          if (existing) continue;
          hits.push({
            key,
            index: at,
            mg: m ? parseFloat(m[1].replace(',', '.')) * (UNIT_TO_MG[m[2].toLowerCase()] || 1) : null,
            unit: m ? m[2].toLowerCase() : null,
            stated: m ? parseFloat(m[1].replace(',', '.')) : null,
          });
        }
      });
    });
    hits.sort((a, b) => a.index - b.index);
    // A word in the warnings ("ask a doctor before use if you take aspirin") is
    // not an active ingredient. Keep only mentions that carry a strength, unless
    // the label gives no strength anywhere near a name.
    const withStrength = hits.filter((h) => h.mg != null);
    const pool = withStrength.length ? withStrength : hits;
    const byKey = new Map();
    pool.forEach((h) => {
      const current = byKey.get(h.key);
      if (!current) { byKey.set(h.key, h); return; }
      if (current.mg == null && h.mg != null) byKey.set(h.key, h);
    });
    return Array.from(byKey.values()).sort((a, b) => a.index - b.index);
  }

  function parseStrength(text) {
    const m = firstMatch(text, [
      /(\d+(?:[.,]\d+)?)\s*(mg|mcg|ug|g)\b/i,
      /(\d+(?:[.,]\d+)?)\s*(?:mg|mcg|g)\s*(?:per|\/)\s*(?:tablet|capsule|dose)/i,
    ]);
    if (!m) return null;
    const value = parseFloat(m[1].replace(',', '.'));
    const unit = m[2].toLowerCase();
    return { value, unit, mg: value * (UNIT_TO_MG[unit] || 1) };
  }

  function parseDoseAmount(text) {
    const m = firstMatch(text, [
      new RegExp('(?:take|chew|swallow|dissolve|use|apply|spray)\\s+(?:up to\\s+)?(\\d+|one|two|three|four|half|a half|single)\\s*(?:[a-z-]+\\s+){0,2}?(' + DOSE_UNITS + ')s?\\b', 'i'),
      new RegExp('(\\d+|one|two|three|four|half)\\s*(' + DOSE_UNITS + ')s?\\b', 'i'),
    ]);
    if (!m) return null;
    return { count: toNumber(m[1]), unit: m[2].toLowerCase().replace(/s$/, '') };
  }

  function parseFrequency(text) {
    const lower = text.toLowerCase();
    if (/as needed|when needed|if needed|prn/.test(lower)) {
      return { perDay: null, asNeeded: true, source: 'as needed' };
    }
    let m = lower.match(/every\s+(\d+)\s*(?:to|-|or)\s*(\d+)\s*hours?/);
    if (m) {
      const avg = (parseInt(m[1], 10) + parseInt(m[2], 10)) / 2;
      return { perDay: 24 / avg, asNeeded: false, everyHours: avg, source: `every ${m[1]}-${m[2]} hours` };
    }
    m = lower.match(/every\s+(\d+)\s*hours?/);
    if (m) {
      const h = parseInt(m[1], 10);
      return { perDay: 24 / h, asNeeded: false, everyHours: h, source: `every ${h} hours` };
    }
    m = lower.match(/(\d+)\s*(?:times?|x)\s*(?:a|per|each)?\s*(?:day|daily)/);
    if (m) return { perDay: parseInt(m[1], 10), asNeeded: false, source: `${m[1]} times a day` };
    if (/twice\s*(?:a|per)?\s*(?:day|daily)/.test(lower)) return { perDay: 2, asNeeded: false, source: 'twice a day' };
    if (/three times\s*(?:a|per)?\s*(?:day|daily)/.test(lower)) return { perDay: 3, asNeeded: false, source: 'three times a day' };
    if (/four times\s*(?:a|per)?\s*(?:day|daily)/.test(lower)) return { perDay: 4, asNeeded: false, source: 'four times a day' };
    if (/(once|one time)\s*(?:a|per)?\s*(?:day|daily)/.test(lower)) return { perDay: 1, asNeeded: false, source: 'once a day' };
    if (/at bedtime|before bed|at night/.test(lower)) return { perDay: 1, asNeeded: false, bedtime: true, source: 'at bedtime' };
    if (/\bdaily\b/.test(lower)) return { perDay: 1, asNeeded: false, source: 'daily' };
    return { perDay: null, asNeeded: false, source: null };
  }

  function parseMaxDaily(text, strengthMg) {
    const lower = text.toLowerCase();
    let m = lower.match(/(?:do not|don't|never)\s+(?:take\s+)?more than\s+([\d,.]+)\s*(mg|tablets?|capsules?|doses?|caplets?)\s*(?:in\s*(?:any\s*)?(?:24|twenty-four)\s*hours?|a day|per day|daily)?/);
    if (!m) m = lower.match(/(?:maximum|max\.?)\s*(?:daily\s*)?(?:dose\s*)?(?:of\s*)?([\d,.]+)\s*(mg|tablets?|capsules?|doses?|caplets?)/);
    if (!m) m = lower.match(/up to\s+([\d,.]+)\s*(mg|tablets?|capsules?|doses?)\s*(?:a day|per day|daily|in 24 hours)/);
    if (!m) return null;
    const value = parseFloat(m[1].replace(/,/g, '').replace(/\.$/, ''));
    const unit = m[2].toLowerCase();
    if (!isFinite(value)) return null;
    if (unit === 'mg') return { value, unit: 'mg', mg: value };
    if (strengthMg) return { value, unit: unit.replace(/s$/, ''), mg: value * strengthMg, derived: true };
    return { value, unit: unit.replace(/s$/, ''), mg: null };
  }

  function parseTiming(text) {
    const lower = text.toLowerCase();
    const withFood = /with (?:a )?(?:meal|food)|after (?:a |each )?(?:meal|eating)|take with food/.test(lower);
    const emptyStomach = /empty stomach|1 hour before (?:a )?meal|30 minutes before (?:a )?meal|before (?:a )?(?:meal|eating)/.test(lower);
    const bedtime = /at bedtime|before bed|at night|bedtime/.test(lower);
    const morning = /in the morning|on waking|when you wake/.test(lower);
    return { withFood, emptyStomach: emptyStomach && !withFood, bedtime, morning };
  }

  function parseDuration(text) {
    const lower = text.toLowerCase();
    let m = lower.match(/(?:for up to|for|up to)\s+(\d+)\s*(days?|weeks?)/);
    if (!m) return null;
    const value = parseInt(m[1], 10);
    return m[2].startsWith('week') ? { value, unit: 'week', days: value * 7 } : { value, unit: 'day', days: value };
  }

  function extractWarnings(text) {
    const lines = normalise(text).split('\n').map((l) => l.trim()).filter(Boolean);
    const out = [];
    const triggers = /^(warnings?|do not use|ask a doctor|ask a pharmacist|stop use|when using|keep out of reach|allergy alert|other information)/i;
    let capture = false;
    for (const line of lines) {
      if (triggers.test(line)) { capture = true; out.push(line); continue; }
      if (capture) {
        if (/^(directions?|other information|questions|active ingredient|inactive)/i.test(line)) { capture = false; continue; }
        out.push(line);
      }
    }
    const joined = out.join(' ');
    const flags = {
      // "Ask a doctor if you have liver disease" is a caution, not a liver-damage
      // warning; only an actual liver warning counts.
      liver: /(liver\s*(?:warning|damage|injury|failure|problem)|harm\s+(?:the\s+|your\s+)?liver)/i.test(joined),
      stomachBleeding: /(stomach bleeding|ulcer|bloody|black stool)/i.test(joined),
      pregnancy: /pregnan/i.test(joined),
      alcohol: /alcohol/i.test(joined),
      driving: /(drows|do not drive|operate machinery|alcohol, sedatives)/i.test(joined),
      children: /children/i.test(joined),
      highBloodPressure: /(blood pressure|heart disease)/i.test(joined),
    };
    return { text: out.join('\n'), flags, hasWarnings: out.length > 0 };
  }

  /**
   * Parse a label into a structured medicine record.
   * Never throws: unreadable input comes back with `confidence: 'low'` and notes.
   */
  function parseLabel(rawText, options) {
    const opts = options || {};
    const text = normalise(rawText);
    const lower = text.toLowerCase();
    const notes = [];

    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const name = (opts.name || lines[0] || 'Unnamed medicine').replace(/[.:]$/, '').slice(0, 120);

    const found = findIngredients(text);
    const ingredient = found.length ? found[0].key : detectIngredient(text);
    const ingredientInfo = ingredient ? INGREDIENTS[ingredient] : null;
    if (!ingredient) notes.push('Could not find a known active ingredient on this label.');
    const info = [];
    if (found.length > 1) info.push(`${found.length} active ingredients on this label — the plan covers each one.`);

    let strength = parseStrength(text);
    if (!strength && found.length && found[0].mg != null) {
      strength = { value: found[0].stated, unit: found[0].unit || 'mg', mg: found[0].mg };
    }
    if (!strength) notes.push('No strength (mg) found — check the box.');

    const dose = parseDoseAmount(text);
    if (!dose) notes.push('Could not read how much to take at one time.');

    const frequency = parseFrequency(text);
    if (!frequency.perDay && !frequency.asNeeded) {
      notes.push('Could not read how often to take it.');
      frequency.perDay = 1;
      frequency.assumed = true;
    }

    const maxDaily = parseMaxDaily(text, strength ? strength.mg : null);
    const timing = parseTiming(text);
    const duration = parseDuration(text);
    const warnings = extractWarnings(text);

    const perDoseMg = strength && dose && dose.count ? strength.mg * dose.count : (strength ? strength.mg : null);
    const effectivePerDay = frequency.asNeeded ? (opts.assumedPerDay || 3) : frequency.perDay;

    const count = dose && dose.count ? dose.count : 1;
    const ingredients = found.map((h) => ({
      key: h.key,
      label: INGREDIENTS[h.key].label,
      stated: h.stated,
      unit: h.unit || 'mg',
      mg: h.mg,
      perDoseMg: h.mg != null ? h.mg * count : null,
      dailyMg: h.mg != null && effectivePerDay ? h.mg * count * effectivePerDay : null,
    }));
    if (!ingredients.length && ingredient) {
      ingredients.push({
        key: ingredient,
        label: INGREDIENTS[ingredient].label,
        mg: strength ? strength.mg : null,
        perDoseMg,
        dailyMg: perDoseMg && effectivePerDay ? perDoseMg * effectivePerDay : null,
      });
    }
    const ingredientSummary = ingredients.length
      ? ingredients.map((i) => (i.mg != null ? `${i.label} ${i.stated != null ? i.stated : i.mg} ${i.unit}` : i.label)).join(' + ')
      : null;

    const record = {
      id: opts.id || `med-${Math.random().toString(36).slice(2, 8)}`,
      name,
      ingredient,
      ingredients,
      ingredientSummary,
      ingredientLabel: ingredientInfo ? ingredientInfo.label : null,
      ingredientClass: ingredientInfo ? ingredientInfo.class : null,
      strength: strength ? { value: strength.value, unit: strength.unit, mg: strength.mg } : null,
      dose: dose || null,
      frequency,
      effectivePerDay,
      maxDaily,
      perDoseMg,
      timing,
      duration,
      warnings,
      notes,
      info,
      confidence: notes.length === 0 ? 'high' : notes.length <= 2 ? 'medium' : 'low',
      raw: text,
    };
    return record;
  }

  // ---------------------------------------------------------------- scheduling

  function minutesToClock(mins) {
    const h = Math.floor(mins / 60) % 24;
    const m = Math.round(mins % 60);
    const ampm = h < 12 ? 'AM' : 'PM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  function clockToMinutes(clock) {
    const m = String(clock).match(/(\d{1,2}):(\d{2})/);
    if (!m) return 8 * 60;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  /**
   * Turn a parsed medicine into dose times inside a waking day.
   * options: { wake: '08:00', sleep: '22:00' }
   */
  function buildSchedule(med, options) {
    const opts = options || {};
    const wake = clockToMinutes(opts.wake || '08:00');
    const sleep = clockToMinutes(opts.sleep || '22:00');
    const doses = [];
    const notes = [];
    const freq = med.frequency || {};

    if (freq.asNeeded) {
      notes.push('Only take this when you need it. Note the time of each dose so you do not double up.');
      return { doses: [], notes, asNeeded: true, window: { wake, sleep } };
    }

    if (freq.everyHours) {
      // "every N hours" means 24/N doses a day; fit that many into the waking
      // window on half-hour marks so the plan is easy to follow.
      const count = Math.max(2, Math.round(24 / freq.everyHours));
      const spread = sleep - wake;
      for (let i = 0; i < count; i += 1) {
        const raw = wake + (spread * i) / (count - 1);
        const rounded = Math.round(raw / 30) * 30;
        doses.push({ minutes: rounded, label: minutesToClock(rounded) });
      }
      notes.push(`That is ${count} doses across the day. Keep the gap between doses at about ${freq.everyHours} hours.`);
    } else {
      const n = Math.max(1, Math.round(freq.perDay || 1));
      const spread = sleep - wake;
      if (n === 1) doses.push({ minutes: wake + 60, label: minutesToClock(wake + 60) });
      else {
        for (let i = 0; i < n; i += 1) {
          const t = Math.round(wake + (spread * i) / (n - 1));
          doses.push({ minutes: t, label: minutesToClock(t) });
        }
      }
    }

    // Timing hints attach to the closest sensible dose.
    if (med.timing && med.timing.withFood) {
      doses.forEach((d) => { d.note = 'with food'; });
    }
    if (med.timing && med.timing.emptyStomach) {
      doses.forEach((d) => { d.note = 'on an empty stomach'; });
    }
    if (med.timing && med.timing.bedtime && doses.length) {
      const lastDose = doses[doses.length - 1];
      lastDose.note = 'at bedtime';
      lastDose.label = minutesToClock(Math.max(lastDose.minutes, sleep - 30));
    }
    if (med.timing && med.timing.withFood) {
      notes.push('Taking it with food lowers the chance of stomach upset.');
    }
    if (med.duration && med.duration.days) {
      notes.push(`Only for ${med.duration.value} ${med.duration.unit}${med.duration.value > 1 ? 's' : ''} unless a doctor says otherwise.`);
    }
    return { doses, notes, asNeeded: false, window: { wake, sleep } };
  }

  // ---------------------------------------------------------------- safety checks

  function comma(n) {
    if (!isFinite(n)) return String(n);
    const abs = Math.abs(n);
    const value = Math.abs(abs - Math.round(abs)) > 1e-9
      ? (abs < 1 ? Math.round(n * 1000) / 1000 : Math.round(n * 10) / 10)
      : Math.round(n);
    const [whole, frac] = String(value).split('.');
    const spaced = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return frac ? `${spaced}.${frac}` : spaced;
  }

  // Small doses read better in mcg: 0.05 mg is 50 mcg.
  function mgText(mg) {
    if (mg != null && Math.abs(mg) < 1) return `${comma(mg * 1000)} mcg`;
    return `${comma(mg)} mg`;
  }

  function pluralUnit(count, unit) {
    const u = String(unit || '');
    if (Math.abs(count - 1) < 1e-9 || /s$/.test(u)) return u;
    return `${u}s`;
  }

  function severityRank(s) {
    return { high: 3, moderate: 2, low: 1, info: 0 }[s] || 0;
  }

  function dailyTotalMg(med, ingredientKey) {
    if (!med.effectivePerDay) return null;
    const list = med.ingredients || [];
    if (ingredientKey) {
      const hit = list.find((i) => i.key === ingredientKey);
      if (hit && hit.dailyMg != null) return hit.dailyMg;
    }
    if (med.perDoseMg && med.effectivePerDay) return med.perDoseMg * med.effectivePerDay;
    const first = list.find((i) => i.dailyMg != null);
    return first ? first.dailyMg : null;
  }

  function limitFor(med, ingredientKey) {
    const key = ingredientKey || med.ingredient;
    if (med.maxDaily && med.maxDaily.mg && (!ingredientKey || ingredientKey === med.ingredient)) return med.maxDaily.mg;
    const info = key ? INGREDIENTS[key] : null;
    return info ? info.maxDailyMg : null;
  }

  /**
   * Check a list of parsed medicines.
   * Returns { flags, byMedicine, summary }
   */
  function checkPlan(meds) {
    const list = (meds || []).filter(Boolean);
    const flags = [];

    // 1. daily limit, checked per active ingredient (combination products count each)
    list.forEach((med) => {
      (med.ingredients || []).forEach((ing) => {
        const info = INGREDIENTS[ing.key];
        if (!info || ing.dailyMg == null) return;
        const limit = info.maxDailyMg;
        if (!limit || ing.dailyMg <= limit) return;
        const ownMax = med.maxDaily && med.maxDaily.mg ? med.maxDaily.mg : null;
        const ownMaxText = med.maxDaily && med.maxDaily.unit !== 'mg'
          ? `${med.maxDaily.value} ${pluralUnit(med.maxDaily.value, med.maxDaily.unit)} (${mgText(ownMax)})`
          : mgText(ownMax);
        const doseText = med.dose ? `${med.dose.count} ${pluralUnit(med.dose.count, med.dose.unit)}` : 'the dose';
        const detail = ownMax && Math.abs(ownMax - limit) > 1
          ? (ownMax > limit
            ? `The label allows up to ${ownMaxText} a day, which is above the ${mgText(limit)} daily limit for ${info.label.toLowerCase()}. Taking ${doseText} ${Math.round(med.effectivePerDay)} times works out to ${mgText(ing.dailyMg)}. Ask a pharmacist which limit to follow.`
            : `The label says up to ${ownMaxText} a day, but taking ${doseText} ${Math.round(med.effectivePerDay)} times works out to ${mgText(ing.dailyMg)} of ${info.label.toLowerCase()}. Ask a pharmacist which limit to follow.`)
          : `Your directions add up to ${mgText(ing.dailyMg)} of ${info.label.toLowerCase()} a day. The safe limit is ${mgText(limit)}${info.maxDailyNote && !info.maxDailyNote.startsWith(comma(limit)) ? ` (${info.maxDailyNote})` : ''}.`;
        flags.push({
          severity: 'high',
          code: 'daily-limit',
          title: `${med.name}: more than the daily limit for ${info.label.toLowerCase()}`,
          detail,
          meds: [med.id],
        });
      });
    });

    // 2. same active ingredient in two products
    const byIngredient = {};
    list.forEach((med) => {
      (med.ingredients || []).forEach((ing) => {
        (byIngredient[ing.key] = byIngredient[ing.key] || []).push(med);
      });
    });
    Object.entries(byIngredient).forEach(([ing, group]) => {
      const unique = group.filter((m, i) => group.indexOf(m) === i);
      if (unique.length < 2) return;
      const info = INGREDIENTS[ing];
      const totalMg = unique.reduce((sum, m) => {
        const hit = (m.ingredients || []).find((i) => i.key === ing);
        return sum + (hit && hit.dailyMg ? hit.dailyMg : 0);
      }, 0);
      const limit = info ? info.maxDailyMg : null;
      const danger = totalMg > 0 && limit && totalMg > limit;
      flags.push({
        severity: danger ? 'high' : 'moderate',
        code: 'duplicate-ingredient',
        title: `Same ingredient twice: ${info ? info.label : ing}`,
        detail:
          `${unique.map((m) => m.name).join(' + ')} all contain ${info ? info.label.toLowerCase() : ing}.` +
          (totalMg ? ` Together that is ${comma(totalMg)} mg a day` : '') +
          (limit ? ` against a ${comma(limit)} mg limit.` : '.') +
          ' Pick one product unless a pharmacist says otherwise.',
        meds: unique.map((m) => m.id),
      });
    });

    // 3. known interactions
    const present = new Set();
    list.forEach((m) => (m.ingredients || []).forEach((i) => present.add(i.key)));
    INTERACTIONS.forEach((rule) => {
      if (present.has(rule.pair[0]) && present.has(rule.pair[1])) {
        const involved = list.filter((m) => (m.ingredients || []).some((i) => rule.pair.indexOf(i.key) >= 0));
        flags.push({
          severity: rule.severity,
          code: rule.code,
          title: rule.title,
          detail: rule.detail,
          meds: involved.map((m) => m.id),
        });
      }
    });

    // 4. spacing rules
    SPACING.forEach((rule) => {
      const a = list.filter((m) => (m.ingredients || []).some((i) => i.key === rule.ingredient));
      const b = list.filter((m) => (m.ingredients || []).some((i) => rule.with.indexOf(i.key) >= 0));
      if (a.length && b.length) {
        flags.push({
          severity: 'moderate',
          code: 'spacing-required',
          title: `Keep ${a[0].name} and ${b[0].name} apart`,
          detail: `Take them at least ${rule.hours} hours apart.`,
          meds: [...a, ...b].map((m) => m.id),
        });
      }
    });

    // 5. sedative load
    const sedating = list.filter((m) => (m.ingredients || []).some((i) => INGREDIENTS[i.key] && INGREDIENTS[i.key].sedating));
    if (sedating.length >= 2) {
      flags.push({
        severity: 'high',
        code: 'sedation-load',
        title: 'Two or more drowsy medicines',
        detail: `${sedating.map((m) => m.name).join(', ')} all cause drowsiness. Do not drive or operate machines.`,
        meds: sedating.map((m) => m.id),
      });
    }

    // 6. blood pressure load
    const pressors = list.filter((m) => (m.ingredients || []).some((i) => INGREDIENTS[i.key] && INGREDIENTS[i.key].raisesBloodPressure));
    if (pressors.length) {
      flags.push({
        severity: 'info',
        code: 'blood-pressure',
        title: 'Decongestant in the list',
        detail: `${pressors.map((m) => m.name).join(', ')} can raise blood pressure. Check the box if you have high blood pressure or heart disease.`,
        meds: pressors.map((m) => m.id),
      });
    }

    // 7. polypharmacy nudge
    if (list.length >= 5) {
      flags.push({
        severity: 'info',
        code: 'polypharmacy',
        title: 'Five or more medicines',
        detail: 'With this many products, a pharmacist review is worth the five minutes.',
        meds: list.map((m) => m.id),
      });
    }

    flags.sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || a.title.localeCompare(b.title));

    const counts = flags.reduce((acc, f) => { acc[f.severity] = (acc[f.severity] || 0) + 1; return acc; }, {});
    const summary = {
      medicines: list.length,
      high: counts.high || 0,
      moderate: counts.moderate || 0,
      low: counts.low || 0,
      info: counts.info || 0,
      status: (counts.high || 0) > 0 ? 'stop' : (counts.moderate || 0) > 0 ? 'check' : 'clear',
    };
    return { flags, summary };
  }

  // ---------------------------------------------------------------- plain language

  const SIMPLE_UNIT = { tablet: 'tablet', capsule: 'capsule', caplet: 'caplet', softgel: 'softgel', pill: 'pill', chewable: 'chewable tablet', sachet: 'sachet', piece: 'piece', puff: 'puff', spray: 'spray', drop: 'drop', teaspoon: 'teaspoon', tsp: 'teaspoon', ml: 'millilitre' };

  function formatAmount(med) {
    if (!med.dose || !med.dose.count) return null;
    const unit = SIMPLE_UNIT[med.dose.unit] || med.dose.unit;
    const plural = med.dose.count === 1 ? unit : `${unit}s`;
    return `${med.dose.count} ${plural}`;
  }

  function formatStrength(med) {
    if (!med.strength) return null;
    if (med.strength.unit === 'mg') return `${med.strength.value} mg`;
    if (med.strength.unit === 'g') return `${med.strength.value} g`;
    if (med.strength.unit === 'mcg' || med.strength.unit === 'ug') return `${med.strength.value} mcg`;
    return `${med.strength.value} ${med.strength.unit}`;
  }

  /**
   * Short sentences a person can read at a glance.
   */
  function plainSummary(med) {
    const out = [];
    const amount = formatAmount(med);
    const strength = formatStrength(med);
    const freq = med.frequency || {};

    const perDose = med.perDoseMg;
    const multi = (med.ingredients || []).length > 1;
    const perDoseText = perDose && med.dose && med.dose.count > 1 ? `${comma(perDose)} mg in total` : strength;
    if (amount && multi) out.push(`Take ${amount} by mouth.`);
    else if (amount && perDoseText) out.push(`Take ${amount} (${perDoseText}) by mouth.`);
    else if (amount) out.push(`Take ${amount} by mouth.`);
    else if (strength) out.push(`This product contains ${strength} per dose.`);

    if (multi) {
      const parts = (med.ingredients || []).map((i) => {
        const perDose = i.mg != null && med.dose && med.dose.count ? i.mg * med.dose.count : i.mg;
        return perDose != null ? `${comma(perDose)} mg ${INGREDIENTS[i.key].label.toLowerCase()}` : INGREDIENTS[i.key].label.toLowerCase();
      });
      out.push(`Each dose carries ${parts.slice(0, -1).join(', ')}${parts.length > 1 ? ' and ' : ''}${parts[parts.length - 1]}.`);
    }

    if (freq.asNeeded) {
      out.push('Take it only when you need it.');
    } else if (freq.everyHours) {
      out.push(`Repeat about every ${freq.everyHours} hours while you are awake.`);
    } else if (freq.perDay === 1) {
      out.push('Take it once a day.');
    } else if (freq.perDay) {
      out.push(`Take it up to ${Math.round(freq.perDay)} times a day.`);
    }

    if (multi && (med.ingredients || []).length) {
      const first = med.ingredients[0];
      if (first.dailyMg != null) {
        out.push(`That is up to ${mgText(first.dailyMg)} of ${INGREDIENTS[first.key].label.toLowerCase()} in a day.`);
      }
    } else if (med.perDoseMg && med.effectivePerDay) {
      if (freq.asNeeded && med.maxDaily && med.maxDaily.mg) {
        out.push(`The label allows up to ${mgText(med.maxDaily.mg)} in a day.`);
      } else {
        out.push(`That is up to ${mgText(med.perDoseMg * med.effectivePerDay)} in a day.`);
      }
    }

    const limitLines = [];
    (med.ingredients || []).forEach((ing) => {
      const info = INGREDIENTS[ing.key];
      if (!info || !info.maxDailyMg) return;
      const note = info.maxDailyNote && !info.maxDailyNote.startsWith(String(info.maxDailyMg / 1000).replace('.0', ''))
        ? ''
        : '';
      limitLines.push(`Stay under ${mgText(info.maxDailyMg)} of ${info.label.toLowerCase()} a day.`);
    });
    if (!limitLines.length) {
      const limit = limitFor(med);
      const info = med.ingredient ? INGREDIENTS[med.ingredient] : null;
      if (limit) limitLines.push(`Stay under ${mgText(limit)} a day${info ? ` (${info.maxDailyNote})` : ''}.`);
    }
    limitLines.slice(0, 3).forEach((line) => out.push(line));

    if (med.timing && med.timing.withFood) out.push('Take it with food.');
    if (med.timing && med.timing.emptyStomach) out.push('Take it on an empty stomach.');
    if (med.timing && med.timing.bedtime) out.push('Take the last dose at bedtime.');

    if (med.duration && med.duration.days) {
      out.push(`Use it for no more than ${med.duration.value} ${med.duration.unit}${med.duration.value > 1 ? 's' : ''}.`);
    }

    const w = med.warnings || { flags: {} };
    if (w.flags && w.flags.liver) out.push('It can harm the liver if you take too much or drink alcohol.');
    if (w.flags && w.flags.stomachBleeding) out.push('Stop and call a doctor if you get stomach pain or black stools.');
    if (w.flags && w.flags.driving) out.push('It can make you drowsy. Do not drive.');
    if (w.flags && w.flags.pregnancy) out.push('Ask a doctor first if you are pregnant or breastfeeding.');
    if (out.length === 1) out.push('Read the box again — this label did not include clear directions.');
    return out;
  }

  /**
   * What to ask a pharmacist, built from this medicine and the rest of the list.
   */
  function pharmacistQuestions(med, plan) {
    const questions = [];
    const res = plan || { flags: [] };
    res.flags.filter((f) => f.meds && f.meds.includes(med.id)).forEach((f) => {
      questions.push(`Is this right for me? ${f.detail}`);
    });
    if ((med.notes || []).length) {
      questions.push('This label was hard to read automatically — can you check the directions with me?');
    }
    if (med.warnings && med.warnings.flags && med.warnings.flags.pregnancy) {
      questions.push('Is this safe with my other conditions or if I become pregnant?');
    }
    if (!questions.length) questions.push('Does this fit with everything else I take?');
    return questions.slice(0, 4);
  }

  const api = {
    INGREDIENTS,
    INTERACTIONS,
    SPACING,
    parseLabel,
    buildSchedule,
    checkPlan,
    plainSummary,
    pharmacistQuestions,
    dailyTotalMg,
    limitFor,
    minutesToClock,
    clockToMinutes,
    _internals: { normalise, toNumber, parseStrength, parseDoseAmount, parseFrequency, parseMaxDaily, parseTiming, parseDuration, extractWarnings, detectIngredient },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PlainDose = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
