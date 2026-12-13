const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('assets/decision-portfolio.js','utf8');
const valid=require('node:vm').runInNewContext(src.slice(src.indexOf('const labels ='),src.indexOf('const recordKey ='))+src.slice(src.indexOf('function validRecord'),src.indexOf("get('portfolio-import').addEventListener"))+';validRecord', {}, {timeout:1000});
const base={month:'2026-10',site:'A',decision:'Cooling',forecast:950,next:'',measured:null};
for(const [status,measured,expected] of [['pending',null,true],['approved',null,true],['measured',0,true],['measured',null,false],[['pending'],null,false],[['measured'],null,false],[['approved'],null,false],[{},null,false]])
  assert.equal(valid({...base,status,measured}),expected,JSON.stringify(status));
