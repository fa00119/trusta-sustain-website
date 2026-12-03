(() => {
  'use strict';

  const items = [
    ['Cryptographic inventory', 'Document public-key algorithms, protocols, dependencies and owners.'],
    ['Data protection horizon', 'Identify information that must remain confidential for an extended period.'],
    ['Vendor readiness', 'Obtain documented vendor migration commitments and limitations.'],
    ['Migration roadmap', 'Assign owners, priorities and milestones for migration.'],
    ['Crypto-agility', 'Document algorithm replacement and rollback capabilities.'],
    ['Validation plan', 'Define interoperability, performance and security acceptance tests.'],
  ];
  const statuses = {
    unknown: 'Unknown / not assessed',
    missing: 'No documented evidence',
    partial: 'Partial documentation',
    reported: 'Documentation reportedly available',
  };
  const form = document.getElementById('q-form');
  const fields = document.getElementById('q-fields');
  const out = document.getElementById('q-result');
  if (!form || !fields || !out) return;

  items.forEach(([name], index) => {
    const label = document.createElement('label');
    label.textContent = name;
    const select = document.createElement('select');
    select.name = 'q' + index;
    for (const [value, text] of Object.entries(statuses)) {
      select.add(new Option(text, value));
    }
    label.append(select);
    fields.append(label);
  });

  fields.addEventListener('change', () => {
    if (out.querySelector('h3')) {
      out.textContent = 'Answers changed. Review evidence gaps again to create a current report.';
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(form);
    const answers = items.map(([name, action], index) => {
      const status = values.get('q' + index);
      const nextStep = status === 'reported'
        ? 'Review supporting evidence and test its sufficiency.'
        : action;
      return { status, text: name + ' | ' + (statuses[status] ?? statuses.unknown) + ' | ' + nextStep };
    });

    const title = 'CONFORM Quantum | Exploratory readiness report';
    const generated = 'Generated: ' + new Date().toISOString();
    const count = answers.filter(({ status }) => status === 'reported').length;
    const summary = count + ' of ' + items.length + ' areas report documentation available (not verified)';
    const uncertainty = 'Verification status: UNCERTAIN — self-report is not independent evidence.';
    const scope = 'Scope: self-reported planning only; not certification, audit, or implementation validation.';
    const references = 'References: NIST FIPS 203 (ML-KEM), 204 (ML-DSA), 205 (SLH-DSA).';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const details = [generated, summary, uncertainty].map(text => {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      return paragraph;
    });
    const list = document.createElement('ul');
    for (const { text } of answers) {
      const item = document.createElement('li');
      item.textContent = text;
      list.append(item);
    }
    const footer = document.createElement('p');
    footer.textContent = scope + ' ' + references;
    const lines = [title, generated, summary, uncertainty, ...answers.map(({ text }) => text), scope, references];

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'btn';
    download.textContent = 'Download readiness report (.txt)';
    download.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'conform-quantum-readiness.txt';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    const print = document.createElement('button');
    print.type = 'button';
    print.className = 'btn';
    print.textContent = 'Print / save as PDF';
    print.addEventListener('click', () => window.print());
    out.replaceChildren(heading, ...details, list, footer, download, print);
  });
})();
