import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {onRequestGet} from '../functions/api/county-boundaries.js';
const polygon=(id,name,x)=>({type:'Feature',properties:{GEOID:id,NAME:name},geometry:{type:'Polygon',coordinates:[[[x,30],[x+1,30],[x+1,31],[x,31],[x,30]]]}});
const data={state:'48',outline:{type:'FeatureCollection',features:[polygon('48','Texas',-100)]},counties:{type:'FeatureCollection',features:[polygon('48439','Tarrant County',-100),polygon('48085','Collin County',-99)]},source:'Census ACS 2024'};
test('state boundary query rejects invalid inputs, preserves names, and refuses partial results',async()=>{
 const original=global.fetch;
 try{
  let calls=0;global.fetch=async url=>{calls++;const u=new URL(url);return Response.json(u.searchParams.has('returnCountOnly')?{count:2}:u.pathname.includes('/80/')?data.outline:data.counties);};
  assert.equal((await onRequestGet({request:new Request('https://test/api/county-boundaries?state=48%27')})).status,400);assert.equal(calls,0);
  const result=await onRequestGet({request:new Request('https://test/api/county-boundaries?state=48')});assert.equal(result.status,200);assert.equal((await result.json()).counties.features[0].properties.NAME,'Tarrant County');
  global.fetch=async()=>Response.json({exceededTransferLimit:true});assert.equal((await onRequestGet({request:new Request('https://test/api/county-boundaries?state=48')})).status,502);
 }finally{global.fetch=original;}
});
test('report outline embeds selected counties, uses no basemap, and rejects missing coverage',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('county_map.js','utf8'),c);const svg=c.CountyMap.svg(data,['48439','48085']);assert.ok(svg.includes('clipPath'));assert.equal((svg.match(/class="selected-county-label"/g)||[]).length,2);assert.ok(svg.includes('Tarrant County'));assert.ok(svg.includes('Collin County'));assert.ok(!svg.includes('NaN'));assert.ok(!svg.includes('<image'));assert.throws(()=>c.CountyMap.svg(data,['48439','48121']));
 const alaska=structuredClone(data);alaska.state='02';alaska.outline.features[0].geometry.coordinates=[[[179,55],[-170,55],[-170,60],[179,60],[179,55]]];assert.ok(!c.CountyMap.svg(alaska,['48439','48085']).includes('NaN'));
});
test('report embeds interstate lines and route labels clipped to the state',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('county_map.js','utf8'),c);
 const roads={...data,interstates:{features:[{properties:{NAME:'I- 35'},geometry:{type:'LineString',coordinates:[[-100,29],[-100,30],[-100,32]]}}]}};
 const html=c.CountyMap.svg(roads,['48439','48085']);assert.ok(html.includes('clip-path="url(#state-road-clip)"'));assert.ok(html.includes('I-35'));assert.ok(html.includes('Interstate highway'));assert.ok(!html.includes('NaN'));
});
test('selected county names appear directly on the map with city and major highway context',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('county_map.js','utf8'),c);
 const context={...data,highways:{features:[{properties:{NAME:'US Hwy 75'},geometry:{type:'LineString',coordinates:[[-100,29],[-100,32]]}}]},cities:[{name:'Dallas',coordinates:[-100,30.2]}]};
 const html=c.CountyMap.svg(context,['48439','48085']),svg=html.slice(0,html.indexOf('</svg>'));
 assert.equal((svg.match(/class="selected-county-label"/g)||[]).length,2);assert.ok(svg.includes('>Tarrant County</text>'));assert.ok(svg.includes('>Collin County</text>'));assert.ok(svg.includes('>Dallas</text>'));assert.ok(svg.includes('US Hwy 75'));assert.ok(html.includes('Major highway'));assert.ok(!svg.includes('NaN'));
});
test('highway and principal-city queries populate map context',async()=>{
 const original=global.fetch;
 try{
  global.fetch=async(url,options)=>{const u=new URL(url);if(u.pathname.includes('/Transportation/')){const form=new URLSearchParams(options.body);assert.equal(form.get('where'),"RTTYP IN ('U','S')");return Response.json({features:[{properties:{NAME:'US 75'},geometry:{type:'LineString',coordinates:[[-100,30],[-100,31]]}}]});}if(u.pathname.includes('/28/')){assert.ok(u.searchParams.get('where').includes("CBSAPCI='Y'"));return Response.json({features:[{attributes:{NAME:'Dallas city',GEOID:'4819000',INTPTLAT:'32.8',INTPTLON:'-96.8'}}]});}return Response.json(u.searchParams.has('returnCountOnly')?{count:2}:u.pathname.includes('/80/')?data.outline:data.counties);};
  const result=await onRequestGet({request:new Request('https://test/api/county-boundaries?state=48&context=2')}),j=await result.json();assert.equal(result.status,200);assert.equal(j.highways.features.length,1);assert.equal(j.cities[0].name,'Dallas');assert.deepEqual(j.cities[0].coordinates,[-96.8,32.8]);assert.equal(j.contextErrors.length,0);
 }finally{global.fetch=original;}
});
test('interstate query requests only interstates and keeps boundary results if roads fail',async()=>{
 const original=global.fetch;let roadCalls=0;
 try{
  global.fetch=async(url,options)=>{if(String(url).includes('/Transportation/')){roadCalls++;const form=new URLSearchParams(options.body);assert.equal(form.get('where'),"RTTYP='I'");assert.equal(form.get('geometryType'),'esriGeometryPolygon');return Response.json({type:'FeatureCollection',features:[{properties:{NAME:'I-35'},geometry:{type:'LineString',coordinates:[[-100,30],[-100,31]]}}]});}const u=new URL(url);return Response.json(u.searchParams.has('returnCountOnly')?{count:2}:u.pathname.includes('/80/')?data.outline:data.counties);};
  const request=new Request('https://test/api/county-boundaries?state=48&interstates=1');let result=await onRequestGet({request});assert.equal((await result.json()).interstates.features.length,1);assert.equal(roadCalls,1);
  const successful=global.fetch;global.fetch=async(url,options)=>String(url).includes('/Transportation/')?Response.json({error:{message:'Unavailable'}}):successful(url,options);
  result=await onRequestGet({request});const json=await result.json();assert.equal(result.status,200);assert.ok(json.interstateError);assert.equal(json.counties.features.length,2);assert.equal(result.headers.get('Cache-Control'),'no-store');
 }finally{global.fetch=original;}
});
test('platform fits the state, highlights selected counties, shows hover names and restores site mode',async()=>{
 let hidden=0,restored=0,fit=0;const layers=[],infos=[];let clicked;
 class Data{constructor(){this.events={};layers.push(this);}addGeoJson(fc){this.fc=fc;}setStyle(style){this.style=style;}setMap(map){this.map=map;}addListener(name,callback){this.events[name]=callback;}forEach(fn){this.fc.features.forEach(f=>fn({getGeometry:()=>({forEachLatLng:callback=>callback({lat:30,lng:-100})})}));}}
 class Info{constructor(){infos.push(this);}close(){this.closed=true;}setContent(c){this.content=c;}setPosition(p){this.position=p;}open(){this.opened=true;}}
 const context=vm.createContext({fetch:async()=>({ok:true,json:async()=>data}),document:{createElement:()=>({})},google:{maps:{Data,InfoWindow:Info,LatLngBounds:class{extend(){}}}},CountyWorkflow:{toggleCounty(id){clicked=id;}},CountySiteMap:{hide(){hidden++;},restore(){restored++;},getMap(){return {fitBounds(){fit++;}};}}});context.window=context;
 vm.runInContext(fs.readFileSync('county_map.js','utf8'),context);context.CountyMap.enter();await context.CountyMap.show('48',['48439']);assert.equal(fit,1);assert.ok(hidden>=1);const countyLayer=layers[0];assert.equal(countyLayer.style({getProperty:()=> '48439'}).strokeWeight,3);assert.equal(countyLayer.style({getProperty:()=> '48085'}).strokeWeight,1);countyLayer.events.mouseover({feature:{getProperty:()=> 'Tarrant County'},latLng:{}});assert.equal(infos[0].content.textContent,'Tarrant County');assert.equal(infos[0].opened,true);countyLayer.events.click({feature:{getProperty:()=> '48439'}});assert.equal(clicked,'48439');countyLayer.events.mouseout();assert.equal(infos[0].closed,true);context.CountyMap.exit();assert.equal(restored,1);assert.equal(countyLayer.map,null);
});
