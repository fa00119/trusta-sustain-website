(() => {
  const get = id => document.getElementById(id);
  const form = get('portfolio-form');
  const field = name => form.elements.namedItem(name);
  const month = get('portfolio-month');
  const site = get('portfolio-site');
  const feedback = get('portfolio-feedback');
  const labels = { pending: 'Awaiting evidence', approved: 'Approved', measured: 'Outcome recorded' };
  const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const validMonth = value => typeof value === 'string' && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
  const siteKey = name => name.trim().toLowerCase();
  const recordKey = record => JSON.stringify([record.month, siteKey(record.site), record.decision.trim().toLowerCase()]);
  const demoMonth = '2026-10';
  const demo = [
    { month: demoMonth, site: 'Illustrative Site A', decision: 'Cooling controls', status: 'measured', forecast: 2400, measured: 1680, next: 'Confirm persistence in next month’s meter data.' },
    { month: demoMonth, site: 'Illustrative Site B', decision: 'Metering retrofit', status: 'approved', forecast: 950, measured: null, next: 'Confirm commissioning date and data owner.' },
    { month: demoMonth, site: 'Illustrative Site B', decision: 'Shift scheduling', status: 'pending', forecast: 600, measured: null, next: 'Obtain production volumes by shift.' }
  ].map(record => ({ ...record, sample: true }));
  let records = [];
  const maxBytes = 2000000;
  const exportBlob = rows => new Blob([JSON.stringify({ version: 1, records: rows })], { type: 'application/json' });
  function commitRecords(rows) {
    if (exportBlob(rows).size > maxBytes) {
      feedback.textContent = 'Combined portfolio exceeds 2 MB. No changes saved. Export the current portfolio and start a separate tab.';
      return false;
    }
    records = rows;
    return true;
  }
  let editing = null;

  function cell(tag, content) {
    const element = document.createElement(tag);
    element.textContent = content;
    return element;
  }

  function render() {
    const all = records.filter(record => record.month === month.value);
    const names = new Map();
    for (const record of all) {
      const key = siteKey(record.site);
      if (!names.has(key)) names.set(key, record.site);
    }
    const sites = [...names.values()].sort();
    const selected = names.get(siteKey(site.value)) || '';
    site.replaceChildren(new Option('All sites', ''), ...sites.map(name => new Option(name, name)));
    site.value = selected;
    const visible = all.filter(record => !selected || siteKey(record.site) === siteKey(selected));
    const totals = (group, prefix) => {
      const outcomes = group.filter(record => record.status === 'measured');
      const sum = (group, key) => group.reduce((total, record) => total + Math.round(record[key] * 100), 0) / 100;
      return [
        ['Forecast · approved and recorded', dollars.format(sum(group.filter(record => record.status !== 'pending'), 'forecast'))],
        ['Measured · recorded outcomes', outcomes.length ? dollars.format(sum(outcomes, 'measured')) : '—'],
        ['Forecast · same recorded outcomes', outcomes.length ? dollars.format(sum(outcomes, 'forecast')) : '—']
      ].map(([label, value]) => [prefix + label, value]);
    };
    const entered = visible.filter(record => !record.sample);
    const examples = visible.filter(record => record.sample);
    const metrics = [
      ...(entered.length || !examples.length ? totals(entered, 'User-entered · ') : []),
      ...(examples.length ? totals(examples, 'Illustrative · ') : [])
    ];
    get('portfolio-metrics').replaceChildren(...metrics.map(([label, value]) => {
      const card = document.createElement('div');
      card.className = 'card';
      card.append(cell('span', label), cell('strong', value));
      return card;
    }));
    const rows = get('portfolio-rows');
    rows.replaceChildren();
    if (!visible.length) {
      const empty = rows.insertRow().insertCell();
      empty.colSpan = 6;
      empty.textContent = 'No decisions for this month and site.';
    }
    for (const record of visible) {
      const row = rows.insertRow();
      const heading = cell('th', record.site + ' · ' + record.decision + (record.sample ? ' (illustrative)' : ''));
      heading.scope = 'row';
      row.append(heading);
      for (const value of [labels[record.status], dollars.format(record.forecast), record.measured === null ? '—' : dollars.format(record.measured), record.next || '—']) {
        row.append(cell('td', value));
      }
      const edit = cell('button', 'Edit');
      edit.type = 'button';
      edit.className = 'btn';
      edit.setAttribute('aria-label', 'Edit ' + record.decision + ' at ' + record.site);
      edit.addEventListener('click', () => {
        editing = record;
        for (const key of ['site', 'decision', 'status', 'forecast', 'measured', 'next']) field(key).value = record[key] ?? '';
        field('comparable').checked = record.status === 'measured';
        syncStatus();
        get('portfolio-form-title').textContent = 'Edit decision for ' + record.month;
        get('portfolio-remove').hidden = false;
        field('site').focus();
      });
      row.insertCell().append(edit);
    }
  }

  function syncStatus() {
    const measured = field('status').value === 'measured';
    field('measured').disabled = field('comparable').disabled = !measured;
    field('measured').required = field('comparable').required = measured;
    get('portfolio-basis-label').hidden = !measured;
  }

  function clearEditor() {
    editing = null;
    get('portfolio-form-title').textContent = 'Add a decision for this month';
    get('portfolio-remove').hidden = true;
  }

  form.addEventListener('reset', () => {
    clearEditor();
    queueMicrotask(syncStatus);
  });
  field('status').addEventListener('change', syncStatus);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!month.reportValidity()) return;
    if (!validMonth(month.value)) {
      feedback.textContent = 'Enter a reporting month with a four-digit year from 0001 to 9999.';
      return;
    }
    const status = field('status').value;
    const record = {
      month: month.value,
      site: field('site').value.trim(),
      decision: field('decision').value.trim(),
      status,
      forecast: field('forecast').valueAsNumber,
      measured: status === 'measured' ? field('measured').valueAsNumber : null,
      next: field('next').value.trim(),
      ...(editing?.sample ? { sample: true } : {})
    };
    if (!record.site || !record.decision) {
      feedback.textContent = 'Enter a site and decision name.';
      return;
    }
    if (!validRecord(record)) {
      feedback.textContent = 'Check the decision details and enter amounts in whole cents.';
      return;
    }
    if (records.some(item => item !== editing && recordKey(item) === recordKey(record))) {
      feedback.textContent = 'This decision already exists for the selected site and month. Edit the existing record.';
      return;
    }
    const updated = editing ? records.map(item => item === editing ? record : item) : [...records, record];
    if (!commitRecords(updated)) return;
    form.reset();
    feedback.textContent = 'Decision saved in this tab.';
    render();
  });
  get('portfolio-remove').addEventListener('click', () => {
    records = records.filter(record => record !== editing);
    form.reset();
    feedback.textContent = 'Decision removed from this tab.';
    render();
  });
  month.addEventListener('change', () => { form.reset(); render(); });
  site.addEventListener('change', () => {
    if (editing && site.value && siteKey(editing.site) !== siteKey(site.value)) {
      form.reset();
      feedback.textContent = 'The site filter changed. Editing ended without saving changes.';
    }
    render();
  });

  get('portfolio-demo').addEventListener('click', () => {
    const existing = new Set(records.map(recordKey));
    const additions = demo.filter(record => !existing.has(recordKey(record))).map(record => ({ ...record }));
    if (!commitRecords([...records, ...additions])) return;
    month.value = demoMonth;
    form.reset();
    feedback.textContent = 'Illustrative records loaded. These are sample projects.';
    render();
  });
  get('portfolio-export').addEventListener('click', () => {
    const blob = exportBlob(records);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'trusta-decision-portfolio.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // Version 1 exports must never carry invisible metadata from imported rows.
  const recordFields = new Set(['month', 'site', 'decision', 'status', 'forecast', 'measured', 'next', 'sample']);
  function validRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record) ||
        Object.keys(record).some(key => !recordFields.has(key))) return false;
    const fits = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
    const amount = value => Number.isFinite(value) && Math.abs(value) <= 1000000000 &&
      Math.round(value * 100) / 100 === value;
    return record && (record.sample === undefined || record.sample === true) && validMonth(record.month) && fits(record.site, 80) && fits(record.decision, 140) &&
      typeof record.status === 'string' && Object.hasOwn(labels, record.status) && amount(record.forecast) && record.forecast >= 0 &&
      (record.status === 'measured' ? amount(record.measured) : record.measured === null) &&
      typeof record.next === 'string' && record.next.length <= 200;
  }

  get('portfolio-import').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > maxBytes) throw Error('File too large.');
      const saved = JSON.parse(await file.text());
      if (saved.version !== 1 || !Array.isArray(saved.records) || !saved.records.every(validRecord)) throw Error('Invalid format.');
      const merged = new Map(records.map(record => [recordKey(record), record]));
      const existingKeys = new Set(merged.keys());
      for (const record of saved.records) {
        const key = recordKey(record);
        const prior = merged.get(key);
        if (prior && ['status', 'forecast', 'measured', 'next', 'sample'].some(field => prior[field] !== record[field])) {
          feedback.textContent = existingKeys.has(key)
            ? 'Conflicting rows with an existing decision in this tab. Compare the month, site and decision before retrying. No records were imported.'
            : 'Conflicting rows for the same month, site and decision. Resolve duplicates in the file. No records were imported.';
          return;
        }
        if (!merged.has(key)) merged.set(key, { ...record, site: record.site.trim(), decision: record.decision.trim() });
      }
      if (!commitRecords([...merged.values()])) return;
      if (saved.records.length) month.value = saved.records.map(record => record.month).sort().at(-1);
      form.reset();
      feedback.textContent = 'Saved records opened. Existing records with the same month, site and decision were kept.';
      render();
    } catch {
      feedback.textContent = 'Could not open this file. Choose a valid Trusta portfolio JSON file under 2 MB.';
    }
  });
  get('portfolio-print').addEventListener('click', () => window.print());
  const today = new Date();
  month.value = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
  render();
})();
