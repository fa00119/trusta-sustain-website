const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('assets/decision-portfolio.js','utf8');
const valid=require('node:vm').runInNewContext(src.slice(src.indexOf('const labels ='),src.indexOf('const recordKey ='))+src.slice(src.indexOf('function validRecord'),src.indexOf("get('portfolio-import').addEventListener"))+';validRecord', {}, {timeout:1000});
const base={month:'2026-10',site:'A',decision:'Cooling',forecast:950,next:'',measured:null};
for(const [status,measured,expected] of [['pending',null,true],['approved',null,true],['measured',0,true],['measured',null,false],[['pending'],null,false],[['measured'],null,false],[['approved'],null,false],[{},null,false]])
  assert.equal(valid({...base,status,measured}),expected,JSON.stringify(status));

for(const [amount,expected] of [[0.004,false],[0.005,false],[0.01,true],[1.15,true],[999999999.99,true],[1000000000,true],[1000000000.01,false]]) {
  assert.equal(valid({...base,status:'approved',forecast:amount}),expected);
  assert.equal(valid({...base,status:'measured',measured:-amount}),expected);
}

const sum=require('node:vm').runInNewContext(src.match(/const sum = [^;]+;/)[0]+'sum',{}, {timeout:1000});
const rows=Array.from({length:5000},(_,i)=>({...base,site:'Site '+i,status:'measured',forecast:999999999.99,measured:-999999999.99}));
assert(rows.every(valid));
assert(Buffer.byteLength(JSON.stringify({version:1,records:rows}))<2000000);
assert.equal(sum(rows,'forecast'),4999999999950);
assert.equal(sum(rows,'measured'),-4999999999950);
assert.equal(sum([{measured:0.1},{measured:0.2},{measured:-0.3}],'measured'),0);
