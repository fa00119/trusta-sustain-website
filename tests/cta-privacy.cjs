const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync('assets/site.js','utf8').split('// Shared CTA analytics')[1].split('// End shared CTA analytics')[0];
assert(!fs.readFileSync('assets/marketing-foundation.js','utf8').includes("track('app_open'"));
const origin='https://trusta-sustain.com';
let click,events;
vm.runInNewContext(code,{URL,location:{origin},document:{baseURI:origin+'/',addEventListener:(_,fn)=>click=fn},trackTrustaEvent:(name,data)=>events.push({name,data})});
for(const [link,expected] of [
 ['https://app.trusta-sustain.com/private','app_open'],
 ['/self-service.html','self_service_start'],
 ['https://poweros.trusta-sustain.com','product_demo_open'],
 ['https://conform.trusta-sustain.com','product_demo_open'],
 ['https://orbit.trusta-sustain.com/demo/orbit','orbit_live_demo_open product_demo_open'],
 ['/contact.html','pilot_inquiry_navigation contact_click'],
 ['mailto:test@example.invalid?subject=Demo','enterprise_contact_intent demo_request_click'],
 ['mailto:test@example.invalid?subject=Investor','enterprise_contact_intent investor_interest_click'],
 ['/other?next=https://app.trusta-sustain.com',''],
 ['https://buy.stripe.com/example','begin_checkout']
]){
 events=[];
 click({target:{closest:()=>({dataset:{},textContent:'PRIVATE',getAttribute:()=>link+(link.includes('?')?'&':'?')+'id=PRIVATE#PRIVATE'})}});
 assert.equal(events.map(e=>e.name).join(' '),expected);
 assert.doesNotMatch(JSON.stringify(events),/PRIVATE|@|https:/);
}
const html=fs.readFileSync('contact.html','utf8');
for(const [intent,name] of [['demo','demo_request_click'],['investor','investor_interest_click']]){
 const matches=[...html.matchAll(/data-intent="([^"]+)" href="([^"]+)"/g)].filter(m=>m[1]===intent);
 assert.equal(matches.length,1);
 const href=matches[0][2].replaceAll('&amp;','&');
 assert.equal(new URL(href).protocol,'mailto:');
 events=[];
 click({target:{closest:()=>({dataset:{intent},getAttribute:()=>href})}});
 assert.deepEqual(events.map(e=>e.name),['enterprise_contact_intent',name]);
 assert.doesNotMatch(JSON.stringify(events),/@|subject|body|mailto/);
}
console.log('12 cases passed');
