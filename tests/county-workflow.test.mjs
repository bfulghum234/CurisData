import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('county workflow loads a state, limits selections, changes focus, generates, and resets on state change',async()=>{
 const registry={};
 class Element{
  constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.events={};this.classList={toggle(){}};this.disabled=false;}
  set id(id){this._id=id;registry[id]=this;}get id(){return this._id;}
  set innerHTML(text){this._html=text;for(const m of text.matchAll(/<(\w+)[^>]*id="([^"]+)"[^>]*>/g)){const e=new Element(m[1]);e.id=m[2];}if(text.includes('county-sort'))registry['county-sort'].value='name';}
  append(...items){this.children.push(...items);}add(item){this.append(item);}before(){}replaceChildren(...items){this.children=items;}setAttribute(){}addEventListener(event,callback){this.events[event]=callback;}
 }
 for(const id of ['report-type-select','run-report-button','workflow-run-help','run-report-step-number','location-step','trade-area-step','report-options-step','report-description']){const e=new Element();e.id=id;}
 registry['report-type-select'].value='specialty-county';
 const manifest=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/manifest.json'));
 const tx=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/TX.json'));
 const context=vm.createContext({document:{getElementById:id=>registry[id],createElement:tag=>new Element(tag),createTextNode:text=>text,head:new Element()},Option:class{constructor(text,value){this.text=text;this.value=value;}},console,fetch:async url=>({ok:true,json:async()=>url.includes('manifest')?manifest:url.includes('/TX.')?tx:JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/CA.json'))})});context.window=context;
 vm.runInContext(fs.readFileSync('county_demand.js','utf8'),context);vm.runInContext(fs.readFileSync('county_workflow.js','utf8'),context);
 await context.CountyWorkflow.activate();assert.equal(registry['location-step'].hidden,true);assert.equal(registry['run-report-button'].disabled,true);
 registry['county-state'].value='TX';await registry['county-state'].events.change();assert.equal(registry['county-overview-body'].children.length,254);
 const choose=id=>{const row=registry['county-overview-body'].children.find(tr=>tr.children[0].children[0].children[1].includes(tx.find(c=>c.fips===id).name.replace(/, [A-Z]{2}$/,'')));const box=row.children[0].children[0].children[0];box.checked=true;box.events.change();};
 choose('48439');assert.equal(registry['run-report-button'].disabled,true);choose('48085');assert.equal(registry['run-report-button'].disabled,false);choose('48121');
 const boxes=registry['county-overview-body'].children.map(tr=>tr.children[0].children[0].children[0]);assert.equal(boxes.filter(b=>b.checked).length,3);assert.ok(boxes.filter(b=>!b.checked).every(b=>b.disabled));
 context.CountyWorkflow.toggleCounty('48001');assert.ok(registry['county-selection-status'].textContent.includes('Deselect one'));
 assert.equal(registry['county-selected'].children.length,3);
 context.CountyWorkflow.toggleCounty('48121');assert.equal(registry['county-selected'].children.length,2);assert.equal(registry['run-report-button'].disabled,false);
 registry['county-search'].value='Collin County';registry['county-search'].events.input();assert.equal(registry['county-overview-body'].children.length,1);
 context.CountyWorkflow.toggleCounty('48121');assert.equal(registry['county-selected'].children.length,3);
 context.CountyWorkflow.toggleCounty('48439');context.CountyWorkflow.toggleCounty('48085');assert.equal(registry['run-report-button'].disabled,true);
 context.CountyWorkflow.toggleCounty('48439');context.CountyWorkflow.toggleCounty('48085');registry['county-search'].value='';registry['county-search'].events.input();
 registry['county-focus'].value='Cardiology';registry['county-focus'].events.change();let generated;await context.CountyWorkflow.generate({contentWindow:{renderCountyReport(payload){generated=payload;}}});assert.equal(generated.specialty,'Cardiology');assert.equal(generated.selected.length,3);assert.equal(generated.state,'Texas');
 registry['county-state'].value='CA';await registry['county-state'].events.change();assert.equal(registry['run-report-button'].disabled,true);assert.equal(registry['county-selected'].children.length,0);
 context.CountyWorkflow.deactivate();assert.equal(registry['location-step'].hidden,false);assert.equal(registry['county-selection-step'].hidden,true);
});
