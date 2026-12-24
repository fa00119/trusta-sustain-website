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
  const upload = status => page.setInputFiles('#portfolio-import',{
    name:'fixture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({version:1,records:[{...row,status}]}))
  });
  await upload(['pending']);
  await page.getByText(/Could not open this file/).waitFor();
  assert.deepEqual(await metrics.allTextContents(),before);
  await upload('pending');
  await page.getByText(/Saved records opened/).waitFor();
  assert.deepEqual(await metrics.allTextContents(),['$0.00','—','—']);
} finally { await browser.close(); }
