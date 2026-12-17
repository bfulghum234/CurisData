(function(root){
 'use strict';
 const cache=new Map();
 async function load(name){if(!cache.has(name))cache.set(name,fetch(`reports/meps-county-v3.1.0/${name}.json`).then(r=>{if(!r.ok)throw Error('County demand data is unavailable. Please retry.');return r.json();}).catch(e=>{cache.delete(name);throw e;}));return cache.get(name);}
 function benchmark(counties,index){const population=counties.reduce((n,c)=>n+c.population,0),visits=counties.reduce((n,c)=>n+c.visits[index],0);if(!(population>0)||!Number.isFinite(visits))throw Error('Incomplete state benchmark');return {population,visits,rate:visits/population};}
 function metrics(c,index,state){if(!(c.population>0))return {rate:null,index:null,equalPopulation:null};const rate=c.visits[index]/c.population;return {rate:rate*1000,index:rate/state.rate*100,equalPopulation:rate*100000};}
 function validate(counties,selected){if(selected.length<2||selected.length>3||new Set(selected).size!==selected.length||selected.some(id=>!counties.some(c=>c.fips===id&&c.population>0)))throw Error('Select two or three distinct counties with population in the selected state.');return selected.map(id=>counties.find(c=>c.fips===id));}
 root.CountyDemand={load,benchmark,metrics,validate};
})(typeof window==='undefined'?globalThis:window);
