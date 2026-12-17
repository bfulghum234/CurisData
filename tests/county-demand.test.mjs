import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const manifest=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/manifest.json'));
const tx=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/TX.json'));
const elements={'pdf-root':{innerHTML:''},'download-btn':{disabled:true}};
const context=vm.createContext({document:{getElementById:id=>elements[id]},location:{search:''},URLSearchParams,console});context.window=context;
vm.runInContext(fs.readFileSync('county_demand.js','utf8'),context);
vm.runInContext(fs.readFileSync('county_report.js','utf8'),context);
test('county snapshot preserves nationwide coverage, valid estimates and demographic denominators',()=>{
 let count=0;const ids=new Set();
 for(const state of manifest.states){const rows=JSON.parse(fs.readFileSync(`reports/meps-county-v3.1.0/${state}.json`));for(const c of rows){assert.equal(c.state,state);assert.ok(!ids.has(c.fips));ids.add(c.fips);count++;assert.equal(c.visits.length,25);assert.equal(c.users.length,25);assert.ok(c.visits.every((v,k)=>Number.isFinite(v)&&v>=c.users[k]));if(c.population>0)for(const values of Object.values(c.profile))assert.ok(Math.abs(values.reduce((a,b)=>a+b,0)-100)<1e-8);}}
 assert.equal(count,3144);assert.equal(manifest.specialties.length,25);
});
test('Texas benchmark pools population and the three-county rates reconcile to the source',()=>{
 const i=manifest.specialties.indexOf('Dermatology'),b=context.CountyDemand.benchmark(tx,i);assert.equal(tx.length,254);assert.ok(Math.abs(b.rate*1000-111.84881605055494)<1e-9);
 for(const [fips,rate] of [['48439',115.8878458461285],['48085',131.24669418468156],['48121',133.53759165761568]]){const c=tx.find(c=>c.fips===fips),m=context.CountyDemand.metrics(c,i,b);assert.ok(Math.abs(m.rate-rate)<1e-9);assert.ok(Math.abs(m.equalPopulation-m.rate*100)<1e-8);}
});
test('county selection rejects duplicates, another state, and unsupported comparison sizes',()=>{
 for(const selected of [[],['48439'],['48439','48439'],['48439','06037'],['48439','48085','48121','48001']])assert.throws(()=>context.CountyDemand.validate(tx,selected));
 assert.equal(context.CountyDemand.validate(tx,['48439','48085']).length,2);
});
test('report renders six source-backed pages, all specialties, and updates focus for two counties',()=>{
 context.renderCountyReport({manifest,counties:tx,selected:['48439','48085','48121'],specialty:'Dermatology',state:'Texas'});
 let html=elements['pdf-root'].innerHTML;assert.equal((html.match(/<section /g)||[]).length,6);for(const number of ['249,067','152,121','130,304','115.9','131.2','133.5'])assert.ok(html.includes(number));assert.equal((html.match(/class="focus-row"/g)||[]).length,1);for(const name of manifest.specialties)assert.ok(html.includes(name.replaceAll('&','&amp;')));assert.ok(html.includes('1 / 6'));assert.ok(context.countyReportReady);
 context.renderCountyReport({manifest,counties:tx,selected:['48085','48121'],specialty:'Cardiology',state:'Texas'});html=elements['pdf-root'].innerHTML;assert.ok(html.includes('Cardiology market comparison'));assert.ok(!html.includes('Tarrant County'));
});
