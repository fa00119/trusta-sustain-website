const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function element() {
  return {
    children: [], value: '', hidden: false,
    addEventListener(name, fn) { this[name] = fn; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    insertRow() { const row = element(); this.append(row); return row; },
    insertCell() { return this.insertRow(); },
    setAttribute() {}, focus() {}
  };
}
const nodes = new Map();
function get(id) {
  if (!nodes.has(id)) nodes.set(id, element());
  return nodes.get(id);
}
get('portfolio-form').elements = { namedItem: get };
vm.runInNewContext(fs.readFileSync('assets/decision-portfolio.js', 'utf8'), {
  document: { getElementById: get, createElement: element }, Option: element, queueMicrotask, Blob
});
const filter = get('portfolio-site');
const rows = get('portfolio-rows');
const remove = get('portfolio-remove');
get('portfolio-demo').click();
filter.value = 'Illustrative Site A';
filter.change();
rows.children[0].children.at(-1).children[0].click();
assert.equal(remove.hidden, false);
filter.value = '';
filter.change();
assert.equal(remove.hidden, false);
filter.value = 'Illustrative Site B';
filter.change();
assert.equal(rows.children.length, 2);
assert.equal(remove.hidden, true, 'Site A removal remains active under Site B');
filter.value = '';
filter.change();
assert.equal(rows.children.length, 3);
