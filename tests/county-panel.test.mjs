import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('county pane synchronizes tabs, focus specialty, keyboard navigation, deselection and site-mode restoration',()=>{
 const ids={};
 class Element{
  constructor(){this.children=[];this.attributes={};this.events={};this.style={};const classes=new Set();this.classList={add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle:(c,on)=>on?classes.add(c):classes.delete(c)};}
  set id(value){this._id=value;ids[value]=this;}get id(){return this._id;}append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];}addEventListener(k,v){this.events[k]=v;}focus(){this.focused=true;}
 }
 const panel=new Element(),map=new Element(),title={textContent:'5-MILE RADIUS DEMOGRAPHICS'};panel.id='demographics-panel';map.id='map';panel.style.display='none';panel.querySelector=()=>title;
 let invalidated=0;const c=vm.createContext({document:{getElementById:id=>ids[id],createElement:()=>new Element(),head:new Element()},CountyPanelHost:{invalidate(){invalidated++;},resize(){}}});c.window=c;
 vm.runInContext(fs.readFileSync('county_demand.js','utf8'),c);vm.runInContext(fs.readFileSync('county_panel.js','utf8'),c);
 const manifest=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/manifest.json')),counties=JSON.parse(fs.readFileSync('reports/meps-county-v3.1.0/TX.json'));
 const update=selected=>c.CountyPanel.update({manifest,counties,selected,specialty:'Dermatology'});
 update([]);assert.equal(title.textContent,'COUNTY DEMOGRAPHICS');assert.ok(panel.classList.contains('county-mode'));assert.equal(panel.style.display,'block');assert.ok(ids['county-demographic-content'].innerHTML.includes('Select counties'));
 update(['48439']);let content=ids['county-demographic-content'];assert.ok(content.innerHTML.includes('Tarrant County'));assert.ok(content.innerHTML.includes('249,067'));assert.ok(content.innerHTML.includes('2,167,390'));assert.ok(content.innerHTML.includes('Age distribution'));assert.ok(content.innerHTML.includes('200%+'));assert.equal(content.attributes['aria-labelledby'],'county-tab-48439');
 update(['48439','48085']);assert.equal(content.attributes['aria-labelledby'],'county-tab-48085');assert.ok(content.innerHTML.includes('152,121'));ids['county-tab-48439'].events.click();assert.equal(content.attributes['aria-labelledby'],'county-tab-48439');assert.equal(ids['county-tab-48439'].attributes['aria-selected'],'true');
 ids['county-tab-48439'].events.keydown({key:'ArrowRight',preventDefault(){}});assert.equal(content.attributes['aria-labelledby'],'county-tab-48085');
 c.CountyPanel.update({manifest,counties,selected:['48439','48085'],specialty:'Cardiology'});assert.ok(content.innerHTML.includes('Cardiology demand'));
 update(['48439']);assert.equal(content.attributes['aria-labelledby'],'county-tab-48439');update([]);assert.ok(content.innerHTML.includes('Select counties'));assert.equal(content.attributes['aria-labelledby'],undefined);
 assert.equal(invalidated,1);c.CountyPanel.exit();assert.equal(title.textContent,'5-MILE RADIUS DEMOGRAPHICS');assert.equal(panel.style.display,'none');assert.equal(panel.classList.contains('county-mode'),false);assert.equal(ids['county-demographics'].hidden,true);assert.equal(map.classList.contains('shrunk'),false);
});
