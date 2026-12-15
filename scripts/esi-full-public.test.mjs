import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const browser = await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 const base='https://trusta-sustain.com';
 const a=await page.goto(base+'/esi-services.html',{waitUntil:'load'});
 assert.equal(a?.status(),200);
 await page.locator('article.es-card').first().waitFor();
 assert.equal(await page.locator('article.es-card').count(),22);
 await page.getByRole('button',{name:'Finance & Incentives'}).click();
 assert.equal(await page.locator('article.es-card').count(),3);
 await page.getByRole('button',{name:'All',exact:true}).click();
 await page.locator('#es-search').fill('carbon');
 assert.ok(await page.locator('article.es-card').count()>=1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);
 const b=await page.goto(base+'/esi-financial-lab.html',{waitUntil:'load'});
 assert.equal(b?.status(),200);
 await page.locator('#cf-gross').waitFor();
 assert.equal(await page.locator('#cf-gross').innerText(),'$494,000');
 assert.equal(await page.locator('#cf-avoided').innerText(),'$93,600');
 await page.getByRole('tab',{name:/Offset integrity/}).click();
 for(const i of await page.locator('#cf-offset-checks input').all())await i.check();
 assert.equal(await page.locator('#cf-offset-status').innerText(),'UNCERTAIN');
 await page.getByRole('tab',{name:/Incentive evidence/}).click();
 assert.equal(await page.locator('#cf-incentive-checks input').count(),6);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+3),false);
 const c=await page.goto(base+'/environmental-sustainability.html',{waitUntil:'load'});
 assert.equal(c?.status(),200);
 assert.ok(await page.locator('a[href="/esi-services.html"]').count()>0);
 assert.ok(await page.locator('a[href="/esi-financial-lab.html"]').count()>0);
 // Intercept only the lab URL to exercise this PR's source in a separate browser page.
 const candidate=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 candidate.on('pageerror',e=>errs.push(e.message));
 const labUrl=base+'/esi-financial-lab.html';
 await candidate.route(labUrl,route=>route.fulfill({path:'esi-financial-lab.html',contentType:'text/html; charset=utf-8'}));
 await candidate.goto(labUrl,{waitUntil:'domcontentloaded'});
 assert.equal(await candidate.locator('#cf-avoided').innerText(),'$93,600');
 const coverage=candidate.locator('#cf-coverage');
 const download=candidate.locator('#cf-download');
 for (const invalid of ['', '-1', '101']) {
  await coverage.fill(invalid);
  assert.equal(await coverage.getAttribute('aria-invalid'),'true');
  assert.match(await candidate.locator('#cf-summary').innerText(),/Scenario incomplete/);
  for (const id of ['gross','net','avoided','covered','tonnes','cost']) {
   assert.equal(await candidate.locator('#cf-'+id).innerText(),'—');
  }
  assert.equal(await download.isDisabled(),true);
 }
 await coverage.fill('0');
 assert.equal(await coverage.getAttribute('aria-invalid'),null);
 assert.equal(await candidate.locator('#cf-avoided').innerText(),'$0');
 assert.equal(await download.isEnabled(),true);
 await coverage.fill('80');
 assert.equal(await candidate.locator('#cf-avoided').innerText(),'$93,600');
 const exported=await Promise.all([candidate.waitForEvent('download'),download.click()]);
 const brief=await readFile(await exported[0].path(),'utf8');
 assert.match(brief,/Assumed coverage \(%\): 80/);
 assert.ok(brief.includes('Illustrative avoided exposure (USD/year): $93,600'));
 await candidate.close();
 assert.deepEqual(errs,[]);
 console.log('ESI production catalog, carbon economics, offset/incentives, mobile UI: PASS');
}finally {await browser.close()}
