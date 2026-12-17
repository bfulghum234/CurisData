(function(root){
 const cache=new Map();
 async function load(state){if(!/^\d{2}$/.test(state))throw Error('Choose a state first');if(!cache.has(state))cache.set(state,fetch(`/api/county-boundaries?state=${state}&interstates=1&context=2`).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'County boundaries unavailable');return data;}).catch(e=>{cache.delete(state);throw e;}));return cache.get(state);}
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const rings=f=>f.geometry.type==='Polygon'?f.geometry.coordinates:f.geometry.coordinates.flat();
 function svg(data,selected){
  const features=data.counties.features.filter(f=>selected.includes(String(f.properties.GEOID)));if(features.length!==selected.length)throw Error('Selected county boundary coverage is incomplete');
  const coords=rings(data.outline.features[0]).flat(),unwrap=x=>data.state==='02'&&x>0?x-360:x;
  const xs=coords.map(c=>unwrap(c[0])),ys=coords.map(c=>c[1]),minY=Math.min(...ys),maxY=Math.max(...ys),cos=Math.cos((minY+maxY)/2*Math.PI/180),minX=Math.min(...xs)*cos,maxX=Math.max(...xs)*cos;
  const scale=Math.min(552/(maxX-minX),290/(maxY-minY)),left=(600-(maxX-minX)*scale)/2,top=(330-(maxY-minY)*scale)/2;
  const path=f=>rings(f).map(r=>'M'+r.map(c=>`${(left+(unwrap(c[0])*cos-minX)*scale).toFixed(2)},${(top+(maxY-c[1])*scale).toFixed(2)}`).join('L')+'Z').join('');
  const colors=['#0b4f3a','#188e75','#3979a0'];
  const project=c=>[(left+(unwrap(c[0])*cos-minX)*scale),(top+(maxY-c[1])*scale)];
  const linePath=coords=>'M'+coords.map(c=>project(c).map(n=>n.toFixed(2)).join(',')).join('L');
  const occupied=[];
  const intersects=(a,b)=>a[0]<b[2]+4&&a[2]+4>b[0]&&a[1]<b[3]+3&&a[3]+3>b[1];
  function place(text,anchor,size,county=false){
   const width=text.length*size*0.55,height=size+4;
   const candidates=county?[[70,-40],[-70,-40],[90,35],[-90,35],[0,-65],[0,65],[110,0],[-110,0],[0,0]]:[[width/2+5,-5],[-width/2-5,-5],[width/2+5,12],[-width/2-5,12]];
   for(const [dx,dy]of candidates){const x=Math.max(width/2+8,Math.min(592-width/2,anchor[0]+dx)),y=Math.max(height,Math.min(316,anchor[1]+dy)),box=[x-width/2,y-height/2,x+width/2,y+height/2];if(occupied.some(b=>intersects(box,b)))continue;occupied.push(box);return {x,y,offset:Math.hypot(x-anchor[0],y-anchor[1])};}
   return null;
  }
  function interior(f){
   const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
   const area=ring=>Math.abs(ring.reduce((sum,p,k)=>{const q=ring[(k+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1];},0));
   const polygon=[...polygons].sort((a,b)=>area(b[0])-area(a[0]))[0],points=polygon[0].map(project),y=(Math.min(...points.map(p=>p[1]))+Math.max(...points.map(p=>p[1])))/2;
   const hits=[];for(const ring of polygon){const ps=ring.map(project);for(let k=1;k<ps.length;k++){const a=ps[k-1],b=ps[k];if((a[1]>y)!==(b[1]>y))hits.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));}}
   hits.sort((a,b)=>a-b);let best=[points[0][0],points[0][0]];for(let k=0;k+1<hits.length;k+=2)if(hits[k+1]-hits[k]>best[1]-best[0])best=[hits[k],hits[k+1]];return [(best[0]+best[1])/2,y];
  }
  const countyAnchors=features.map(f=>({f,anchor:interior(f)}));
  const countyNames=countyAnchors.map(({f,anchor})=>{
   const name=String(f.properties.NAME),label=place(name,anchor,11,true),color=colors[selected.indexOf(String(f.properties.GEOID))];if(!label)return '';
   return `<g class="selected-county-label">${label.offset>10?`<path d="M${anchor.join(',')}L${label.x},${label.y}" fill="none" stroke="${color}" stroke-width="0.8"/><circle cx="${anchor[0]}" cy="${anchor[1]}" r="2" fill="${color}"/>`:''}<text x="${label.x}" y="${label.y}" dominant-baseline="middle" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="11" font-weight="700" fill="${color}" stroke="white" stroke-width="3.5" paint-order="stroke">${esc(name)}</text></g>`;
  }).join('');
  const cityMarks=(data.cities||[]).map(c=>({...c,point:project(c.coordinates)})).sort((a,b)=>(b.area||0)-(a.area||0)||Math.min(...countyAnchors.map(c=>Math.hypot(c.anchor[0]-a.point[0],c.anchor[1]-a.point[1])))-Math.min(...countyAnchors.map(c=>Math.hypot(c.anchor[0]-b.point[0],c.anchor[1]-b.point[1])))).map(c=>{const p=c.point;if(p[0]<8||p[0]>592||p[1]<8||p[1]>316)return '';const label=place(c.name,p,8);return label?`<g class="city-label"><circle cx="${p[0]}" cy="${p[1]}" r="1.8" fill="#45556b"/><text x="${label.x}" y="${label.y}" text-anchor="middle" dominant-baseline="middle" font-size="8" font-family="Segoe UI, sans-serif" fill="#34465d" stroke="white" stroke-width="2.5" paint-order="stroke">${esc(c.name)}</text></g>`:'';}).join('');
  const majorPaths=(data.highways?.features||[]).map(f=>`<path d="${(f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates).map(linePath).join('')}" fill="none" stroke="#a4a9ae" stroke-width="0.6" opacity="0.75"><title>${esc(f.properties.NAME||'Major highway')}</title></path>`).join('');
  const routeLabels=new Map();
  const roadPaths=(data.interstates?.features||[]).map(f=>{
   const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
   const name=String(f.properties.NAME||'');
   for(const line of lines){const points=line.map(project),length=points.slice(1).reduce((sum,p,k)=>sum+Math.hypot(p[0]-points[k][0],p[1]-points[k][1]),0);if(length>(routeLabels.get(name)?.length||8))routeLabels.set(name,{length,point:points[Math.floor(points.length/2)]});}
   return `<path d="${lines.map(linePath).join('')}" fill="none" stroke="#b27d43" stroke-width="1.1" opacity="0.8"><title>${esc(name)}</title></path>`;
  }).join('');
  const labels=[...routeLabels].map(([name,{point}])=>{const text=name.replace(/^Interstate\s+/i,'I-').replace(/^I-\s*/,'I-'),label=place(text,point,8);return label?`<text x="${label.x}" y="${label.y}" font-size="8" font-family="Segoe UI, sans-serif" text-anchor="middle" fill="#825522" stroke="white" stroke-width="2.5" paint-order="stroke">${esc(text)}</text>`:'';}).join('');
  const highways=`<defs><clipPath id="state-road-clip"><path d="${path(data.outline.features[0])}" fill-rule="evenodd" clip-rule="evenodd"/></clipPath></defs><g clip-path="url(#state-road-clip)">${majorPaths}${roadPaths}${labels}</g>`;
  return `<figure class="county-outline-map"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 330" role="img" aria-label="State outline with named selected counties, interstate and major highways, and principal cities">${highways}<path d="${path(data.outline.features[0])}" fill="none" stroke="#61796c" stroke-width="1.5" fill-rule="evenodd"/>${features.map(f=>`<path d="${path(f)}" fill="none" stroke="${colors[selected.indexOf(String(f.properties.GEOID))]}" stroke-width="2.5" fill-rule="evenodd"><title>${esc(f.properties.NAME)}</title></path>`).join('')}${cityMarks}${countyNames}</svg><figcaption>${selected.map((id,k)=>`<span style="color:${colors[k]}">— ${esc(features.find(f=>String(f.properties.GEOID)===id).properties.NAME)}</span>`).join(' &nbsp; ')}${data.interstates?.features.length?' &nbsp; <span style="color:#825522">— Interstate highway</span>':''}${data.highways?.features.length?' &nbsp; <span style="color:#727b85">— Major highway</span>':''}${data.cities?.length?' &nbsp; • Principal city':''}<br><small>${esc(data.source)}${data.interstates?' · Census TIGERweb Transportation':''}${data.interstateError?' · '+esc(data.interstateError):''}${data.contextErrors?.length?' · '+esc(data.contextErrors.join(' ')):''}</small></figcaption></figure>`;
 }
 let countyLayer,stateLayer,info,revision=0;
 function enter(){const site=root.CountySiteMap;if(!site)return;site.hide();}
 function exit(){revision++;countyLayer?.setMap(null);stateLayer?.setMap(null);info?.close();countyLayer=null;stateLayer=null;root.CountySiteMap?.restore();}
 function highlight(selected){countyLayer?.setStyle(f=>({strokeColor:selected.includes(String(f.getProperty('GEOID')))?'#0b4f3a':'#627f73',strokeWeight:selected.includes(String(f.getProperty('GEOID')))?3:1,fillColor:'#4ecba0',fillOpacity:selected.includes(String(f.getProperty('GEOID')))?0.15:0,zIndex:selected.includes(String(f.getProperty('GEOID')))?3:1}));}
 async function show(state,selected=[]){const token=++revision;countyLayer?.setMap(null);stateLayer?.setMap(null);info?.close();if(!state)return null;const data=await load(state);if(token!==revision)return null;const map=root.CountySiteMap?.getMap();if(!map)return data;enter();countyLayer=new google.maps.Data({map});countyLayer.addGeoJson(data.counties);stateLayer=new google.maps.Data({map});stateLayer.addGeoJson(data.outline);stateLayer.setStyle({strokeColor:'#17352b',strokeWeight:2,fillOpacity:0,clickable:false,zIndex:0});highlight(selected);info=new google.maps.InfoWindow({disableAutoPan:true});countyLayer.addListener('mouseover',e=>{const name=document.createElement('div');name.textContent=e.feature.getProperty('NAME');info.setContent(name);info.setPosition(e.latLng);info.open({map,shouldFocus:false});});countyLayer.addListener('mouseout',()=>info.close());countyLayer.addListener('click',e=>root.CountyWorkflow?.toggleCounty(String(e.feature.getProperty('GEOID'))));const bounds=new google.maps.LatLngBounds();stateLayer.forEach(f=>f.getGeometry().forEachLatLng(p=>bounds.extend(p)));map.fitBounds(bounds,40);return data;}
 root.CountyMap={load,svg,enter,exit,show,highlight};
})(typeof window==='undefined'?globalThis:window);
