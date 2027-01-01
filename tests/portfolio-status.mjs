// Run from repository root with Playwright installed: node tests/portfolio-status.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*', route => route.abort());
  await page.setContent((await readFile('decision-portfolio.html','utf8')).replace(/<script[^>]*>[\s\S]*?<\/script>/gi,''));
  await page.addScriptTag({path:'assets/decision-portfolio.js'});
  await page.click('#portfolio-demo');
  const metrics = page.locator('#portfolio-metrics strong');
  const before = await metrics.allTextContents();
  assert.deepEqual(before,['$3,350.00','$1,680.00','$2,400.00']);
  const row = {month:'2026-11',site:'A',decision:'Cooling',forecast:2400,measured:null,next:'',sample:true};
  const upload = (status, overrides = {}) => page.setInputFiles('#portfolio-import',{
    name:'fixture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({version:1,records:[{...row,status,...overrides}]}))
  });
  await upload(['pending']);
  await page.getByText(/Could not open this file/).waitFor();
  assert.deepEqual(await metrics.allTextContents(),before);
  await upload('pending');
  await page.getByText(/Saved records opened/).waitFor();
  assert.deepEqual(await metrics.allTextContents(),['$0.00','—','—']);
  const feedback = page.locator('#portfolio-feedback');
  for (const overrides of [{forecast: 0.005, measured: 0}, {forecast: 1, measured: -0.005}]) {
    await feedback.evaluate(node => { node.textContent = ''; });
    await upload('measured', {month:'2026-12', ...overrides});
    await page.getByText(/Could not open this file/).waitFor({timeout:2000});
    assert.deepEqual(await metrics.allTextContents(),['$0.00','—','—']);
  }
  await upload('measured', {month:'2026-12',forecast:0.29,measured:-1.15});
  await page.getByText(/Saved records opened/).waitFor();
  assert.deepEqual(await metrics.allTextContents(),['$0.29','-$1.15','$0.29']);
  const downloadRecords = async () => {
    const pending = page.waitForEvent('download');
    await page.click('#portfolio-export');
    return JSON.parse(await readFile(await (await pending).path(), 'utf8')).records;
  };
  const snapshot = await downloadRecords();
  await feedback.evaluate(node => { node.textContent = ''; });
  await upload('approved', {decision:'Extra field', privateNote:'synthetic-hidden-marker'});
  await feedback.filter({hasText:/Could not open|Saved records/}).waitFor();
  assert.deepEqual(await downloadRecords(), snapshot, 'Unexpected fields must not travel in shared JSON');
  // UTF-8 byte size differs from character count. Keep the visible month small.
  const batch = (prefix, count) => Buffer.from(JSON.stringify({version:1,
    records:Array.from({length:count}, (_,i) => ({...row, month:i?'2025-01':'2027-01',
      decision:prefix+i, next:'水'.repeat(200), status:'approved'}))}));
  const openBatch = async buffer => {
    await feedback.evaluate(node => { node.textContent = ''; });
    await page.setInputFiles('#portfolio-import',{name:'batch.json',mimeType:'application/json',buffer});
    await feedback.filter({hasText:/Saved records|2 MB|Conflicting rows/}).waitFor({timeout:5000});
  };
  const same = {next:'', month:'2028-03', site:'East', decision:'Fans', status:'measured', forecast:100, measured:80};
  for (const patch of [{measured:-20}, {sample:true}, {forecast:110}, {next:'Check again'}]) {
    await openBatch(Buffer.from(JSON.stringify({version:1, records:[
      {...same,decision:'Unrelated'}, same, {...same,site:' east ',decision:'FANS',...patch}
    ]})));
    assert.match(await feedback.innerText(), /Conflicting rows/);
    assert.deepEqual(await downloadRecords(),snapshot);
  }
  // Capture the generated Blob in-page for repeated export checks.
  // Keep native downloads below for the file round trip.
  const inspectExport = () => page.evaluate(async () => {
    const create = URL.createObjectURL;
    const click = HTMLAnchorElement.prototype.click;
    let blob;
    try {
      URL.createObjectURL = value => { blob = value; return create.call(URL,value); };
      HTMLAnchorElement.prototype.click = () => {};
      document.getElementById('portfolio-export').click();
      return JSON.parse(await blob.text()).records;
    } finally {
      URL.createObjectURL = create;
      HTMLAnchorElement.prototype.click = click;
    }
  });
  const existing = snapshot.find(r => r.site === 'A' && r.decision === 'Cooling');
  assert.ok(existing);
  for (const patch of [{forecast:2500}, {sample:undefined}, {status:'approved'}]) {
    await openBatch(Buffer.from(JSON.stringify({version:1, records:[
      same, {...existing,site:' a ',decision:'COOLING',...patch}
    ]})));
    assert.match(await feedback.innerText(), /Conflicting rows with an existing decision/);
    assert.deepEqual(await inspectExport(),snapshot);
  }
  await openBatch(batch('First',2500));
  const saved = await downloadRecords();
  assert.equal(saved.length, snapshot.length + 2500);
  const pending = page.waitForEvent('download');
  await page.click('#portfolio-export');
  const bytes = await readFile(await (await pending).path());
  assert.ok(bytes.length <= 2000000, 'Export exceeds import limit: '+bytes.length);
  await openBatch(bytes);
  assert.match(await feedback.innerText(), /Saved records/);
  await openBatch(batch('Second',500));
  assert.match(await feedback.innerText(), /2 MB/);
  assert.deepEqual(await downloadRecords(),saved);
  await openBatch(Buffer.from(JSON.stringify({version:1, records:['North','north','NORTH','West'].map((site,i) =>
    ({...row, month:'2029-01', site, decision:'D'+i, status:'measured',forecast:100, measured:80}))})));
  await page.selectOption('#portfolio-site','North');
  assert.equal(await page.locator('#portfolio-site option').count(),3);
  assert.deepEqual(await metrics.allTextContents(),['$300.00','$240.00','$300.00']);
} finally { await browser.close(); }
