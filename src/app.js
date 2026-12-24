/* PlainDose UI — wires the engine to the page. No framework, no build step. */
(function () {
  'use strict';

  const PD = window.PlainDose;
  const $ = (id) => document.getElementById(id);

  const state = {
    current: null,
    plan: null,
    schedule: null,
    list: [],
    apiKey: '',
    lang: 'English',
    aiText: '',
  };

  // ------------------------------------------------------------------ samples

  function renderSamples() {
    const wrap = $('samples');
    (window.PLAINDOSE_SAMPLES || []).forEach((sample) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = sample.label;
      b.addEventListener('click', () => {
        $('label-text').value = sample.text;
        readLabel(sample.label);
      });
      wrap.appendChild(b);
    });
  }

  // ------------------------------------------------------------------ reading

  function readLabel(forcedName) {
    const text = $('label-text').value;
    if (!text.trim()) {
      $('empty-state').hidden = false;
      $('card').hidden = true;
      return;
    }
    const med = PD.parseLabel(text, forcedName ? { name: forcedName } : {});
    state.current = med;
    state.schedule = PD.buildSchedule(med, {});
    state.plan = PD.checkPlan([med]);
    state.aiText = '';
    $('ai-wrap').hidden = true;
    renderCard();
  }

  function confidenceLabel(med) {
    if (med.confidence === 'high') return 'Label read cleanly';
    if (med.confidence === 'medium') return 'Partly read — check the box';
    return 'Hard to read — ask a pharmacist';
  }

  function renderCard() {
    const med = state.current;
    if (!med) return;
    $('empty-state').hidden = true;
    $('card').hidden = false;

    $('med-name').textContent = med.name;
    $('med-ingredient').textContent = med.ingredientSummary
      ? `${med.ingredientSummary}`
      : med.ingredientLabel
        ? `${med.ingredientLabel} · ${med.ingredientClass}`
        : 'Active ingredient not recognised';
    const conf = $('med-confidence');
    conf.textContent = confidenceLabel(med);
    conf.style.background = med.confidence === 'high' ? 'var(--teal-soft)' : med.confidence === 'medium' ? 'var(--moderate-bg)' : 'var(--high-bg)';
    conf.style.color = med.confidence === 'high' ? 'var(--teal-dark)' : med.confidence === 'medium' ? 'var(--moderate)' : 'var(--high)';

    const plain = $('plain-list');
    plain.innerHTML = '';
    PD.plainSummary(med).forEach((sentence) => {
      const li = document.createElement('li');
      li.textContent = sentence;
      plain.appendChild(li);
    });

    const timeline = $('timeline');
    timeline.innerHTML = '';
    const sched = state.schedule;
    if (sched.asNeeded) {
      const li = document.createElement('li');
      li.textContent = 'When you need it';
      timeline.appendChild(li);
    } else {
      sched.doses.forEach((dose) => {
        const li = document.createElement('li');
        li.textContent = dose.label;
        if (dose.note) {
          const span = document.createElement('span');
          span.className = 'note';
          span.textContent = dose.note;
          li.appendChild(span);
        }
        timeline.appendChild(li);
      });
    }
    $('timeline-notes').textContent = sched.notes.join(' ');

    renderFlags(state.plan.flags, $('flags'));

    const ask = $('ask');
    ask.innerHTML = '';
    PD.pharmacistQuestions(med, state.plan).forEach((q) => {
      const li = document.createElement('li');
      li.textContent = q;
      ask.appendChild(li);
    });

    $('list-panel').hidden = state.list.length === 0;
  }

  function renderFlags(flags, target) {
    target.innerHTML = '';
    if (!flags.length) {
      const li = document.createElement('li');
      li.className = 'info';
      li.innerHTML = '<strong>Nothing to check.</strong><p>No known clash with your other medicines in this list.</p>';
      target.appendChild(li);
      return;
    }
    flags.forEach((flag) => {
      const li = document.createElement('li');
      li.className = flag.severity;
      const strong = document.createElement('strong');
      const sev = document.createElement('span');
      sev.className = 'sev';
      sev.textContent = flag.severity;
      strong.appendChild(sev);
      strong.appendChild(document.createTextNode(flag.title));
      const p = document.createElement('p');
      p.textContent = flag.detail;
      li.appendChild(strong);
      li.appendChild(p);
      target.appendChild(li);
    });
  }

  // ------------------------------------------------------------------ my list

  function renderList() {
    const panel = $('list-panel');
    panel.hidden = state.list.length === 0;
    $('list-count').textContent = String(state.list.length);
    const ul = $('med-list');
    ul.innerHTML = '';
    state.list.forEach((med) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = med.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove ${med.name}`);
      remove.addEventListener('click', () => {
        state.list = state.list.filter((m) => m.id !== med.id);
        renderList();
        updateListSummary();
      });
      li.appendChild(name);
      li.appendChild(remove);
      ul.appendChild(li);
    });
    updateListSummary();
  }

  function updateListSummary() {
    const summaryBox = $('list-summary');
    if (!state.list.length) { summaryBox.innerHTML = ''; return; }
    const plan = PD.checkPlan(state.list);
    const banner = document.createElement('div');
    banner.className = `status-banner ${plan.summary.status}`;
    const together = state.list.length > 1 ? ' these together' : ' this';
    const headline = plan.summary.status === 'stop'
      ? `Stop and ask a pharmacist before taking${together}.`
      : plan.summary.status === 'check'
        ? 'Worth checking with a pharmacist.'
        : 'No known clash in this list.';
    banner.innerHTML = `<div>${headline}</div><div class="sub">${plan.summary.high} high · ${plan.summary.moderate} to check · ${plan.summary.low + plan.summary.info} notes</div>`;
    summaryBox.innerHTML = '';
    summaryBox.appendChild(banner);

    const ul = document.createElement('ul');
    ul.className = 'flags';
    renderFlags(plan.flags.filter((f) => f.meds && f.meds.length > 1), ul);
    summaryBox.appendChild(ul);
  }

  // ------------------------------------------------------------------ AI explanation

  const MODELS = ['gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest'];

  function buildPrompt(med, summary, lang) {
    return [
      'You are a community pharmacist writing for someone who finds medicine labels hard to read.',
      `Rewrite this medicine plan in ${lang}. Use short sentences, everyday words, and no medical jargon.`,
      'Keep every number exactly as given. Do not add advice about conditions you were not told about. Do not claim to know the person.',
      'Write 4 to 6 sentences, then one line starting with "Ask a pharmacist:" with a single question.',
      '',
      'Medicine:',
      JSON.stringify({
        name: med.name,
        ingredient: med.ingredientLabel,
        strengthMg: med.strength ? med.strength.mg : null,
        perDoseMg: med.perDoseMg,
        timesPerDay: med.effectivePerDay,
        withFood: med.timing.withFood,
        emptyStomach: med.timing.emptyStomach,
        dailyLimitMg: PD.limitFor(med),
      }, null, 2),
      '',
      'Existing plain summary:',
      summary.join(' '),
    ].join('\n');
  }

  async function explainWithAI() {
    const med = state.current;
    if (!med) return;
    const box = $('ai-text');
    $('ai-wrap').hidden = false;
    $('ai-lang').textContent = state.lang;
    if (!state.apiKey) {
      box.textContent = 'Add a Google AI Studio key under "AI settings" to get a rewrite in your own language. The rest of PlainDose works without one.';
      return;
    }
    box.textContent = 'Writing a plainer version…';
    const summary = PD.plainSummary(med);
    const prompt = buildPrompt(med, summary, state.lang);
    let lastError = null;
    let firstError = null;
    for (const model of MODELS) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(state.apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2048, thinkingConfig: { thinkingBudget: 0 } } }),
        });
        if (res.status === 404) { lastError = new Error(`model ${model} not found`); if (!firstError) firstError = lastError; continue; }
        if (!res.ok) {
          const detail = await res.text();
          lastError = new Error(`AI request failed (${res.status}): ${detail.slice(0, 160)}`);
          if (!firstError) firstError = lastError;
          // a busy, rate-limited or picky model is worth retrying on the next one
          if (res.status === 429 || res.status >= 500 || res.status === 400) continue;
          break;
        }
        const data = await res.json();
        const text = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || [])
          .map((p) => p.text || '').join('').trim();
        if (!text) { lastError = new Error('The model returned an empty answer.'); continue; }
        state.aiText = text;
        box.textContent = text;
        return;
      } catch (err) {
        lastError = err;
      }
    }
    const shown = firstError || lastError;
    box.textContent = `Could not write the AI version: ${shown ? shown.message : 'unknown error'}. The plain summary above still applies.`;
    state.aiText = '';
  }

  // ------------------------------------------------------------------ actions

  function copyPlan() {
    const med = state.current;
    if (!med) return;
    const lines = [med.name, ''];
    PD.plainSummary(med).forEach((s) => lines.push(`- ${s}`));
    const sched = state.schedule;
    if (sched && sched.doses.length) lines.push('', `Doses: ${sched.doses.map((d) => d.label).join(', ')}`);
    if (state.aiText) lines.push('', state.aiText);
    const text = lines.join('\n');
    const done = () => {
      const btn = $('btn-copy');
      const old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(done);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    }
  }

  function addToList() {
    const med = state.current;
    if (!med) return;
    if (state.list.some((m) => m.id === med.id)) return;
    state.list.push(med);
    renderList();
    const btn = $('btn-add');
    const old = btn.textContent;
    btn.textContent = 'Added';
    setTimeout(() => { btn.textContent = old; }, 1400);
  }

  // ------------------------------------------------------------------ wiring

  document.addEventListener('DOMException', () => {});
  renderSamples();

  $('btn-parse').addEventListener('click', () => readLabel());
  $('btn-clear').addEventListener('click', () => {
    $('label-text').value = '';
    state.current = null;
    $('card').hidden = true;
    $('empty-state').hidden = false;
  });
  $('btn-add').addEventListener('click', addToList);
  $('btn-ai').addEventListener('click', explainWithAI);
  $('btn-copy').addEventListener('click', copyPlan);
  $('btn-print').addEventListener('click', () => window.print());
  $('btn-clear-list').addEventListener('click', () => { state.list = []; renderList(); });
  $('btn-settings').addEventListener('click', () => {
    const box = $('settings');
    box.hidden = !box.hidden;
    $('btn-settings').setAttribute('aria-expanded', String(!box.hidden));
  });
  $('btn-save-key').addEventListener('click', () => {
    state.apiKey = $('api-key').value.trim();
    $('api-key').value = '';
    $('key-state').textContent = state.apiKey ? 'Key saved in this tab only.' : 'No key saved.';
  });
  $('lang').addEventListener('change', (e) => { state.lang = e.target.value; });

  // keyboard: Ctrl/Cmd+Enter reads the label
  $('label-text').addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') readLabel();
  });

  // expose a small hook for the demo recording and for manual testing
  window.PlainDoseApp = {
    readLabel,
    addToList,
    explainWithAI,
    state,
    loadSample(key) {
      const sample = (window.PLAINDOSE_SAMPLES || []).find((s) => s.key === key);
      if (!sample) return;
      $('label-text').value = sample.text;
      readLabel(sample.label);
    },
  };
})();
