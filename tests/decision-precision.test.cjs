const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('brief preserves small quantities and requires comparable outcomes', () => {
  const fields = {
    decision: {value:'Synthetic'}, stage: {value:'Review'}, question: {value:''},
    predicted: {valueAsNumber:0.004}, measured: {valueAsNumber:0.002},
    'outcome-unit': {value:'MWh'}, comparable: {checked:false}
  };
  const nodes = {};
  const document = {getElementById(id) {
    return nodes[id] ??= {
      addEventListener(name, fn) { this[name] = fn; },
      elements: {namedItem: name => fields[name]},
      querySelectorAll: () => [], replaceChildren() {}, focus() {}
    };
  }};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/decision-review.js'), 'utf8'), {document, window:{}});
  function render() {
    nodes['decision-review'].submit({preventDefault() {}});
    return nodes['decision-outcome'].textContent;
  }
  assert.doesNotMatch(render(), /50%/);
  fields.comparable.checked = true;
  assert.match(render(), /^0\.002 MWh measured versus 0\.004 predicted\. Realization: 50%/);
  fields.measured.valueAsNumber = -0.001;
  assert.match(render(), /^-0\.001 MWh measured versus 0\.004 predicted\. Realization: -25%/);
  fields.predicted.valueAsNumber = 0;
  assert.doesNotMatch(render(), /Realization:/);
});
