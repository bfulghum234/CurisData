const ROOT='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_ACS2024/MapServer';
const STATES=new Set('01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56'.split(' '));
export async function onRequestGet({request,waitUntil}){
 const params=new URL(request.url).searchParams,state=params.get('state');
 if(!STATES.has(state))return Response.json({error:'Invalid state FIPS.'},{status:400});
 const cache=globalThis.caches?.default;if(cache){const hit=await cache.match(request);if(hit)return hit;}
 try{
  async function query(layer,extra){const u=new URL(`${ROOT}/${layer}/query`);for(const [k,v]of Object.entries({where:`STATE='${state}'`,...extra}))u.searchParams.set(k,v);const r=await fetch(u,{signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error();const j=await r.json();if(j.error||j.exceededTransferLimit)throw Error();return j;}
  const options={f:'geojson',outFields:'GEOID,NAME,STATE',returnGeometry:'true',outSR:'4326',geometryPrecision:'4',maxAllowableOffset:'0.003'};
  const [outline,counties,count]=await Promise.all([query(80,options),query(82,options),query(82,{f:'json',returnCountOnly:'true'})]);
  if(outline.features?.length!==1||!counties.features?.length||counties.features.length!==count.count)throw Error();
  for(const f of [...outline.features,...counties.features])if(!['Polygon','MultiPolygon'].includes(f.geometry?.type))throw Error();
  let interstates,interstateError;
  if(params.get('interstates')==='1'){
   try{
    const shape=outline.features[0].geometry;
    const rings=shape.type==='Polygon'?shape.coordinates:shape.coordinates.flat();
    const form=new URLSearchParams({f:'geojson',where:"RTTYP='I'",geometry:JSON.stringify({rings,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPolygon',inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'NAME,RTTYP',returnGeometry:'true',outSR:'4326',geometryPrecision:'4',maxAllowableOffset:'0.003',resultRecordCount:'10000'});
    const r=await fetch('https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/0/query',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(45000)});
    const roads=await r.json();
    if(!r.ok||roads.error||roads.exceededTransferLimit||!Array.isArray(roads.features)||roads.features.some(f=>!['LineString','MultiLineString'].includes(f.geometry?.type)))throw Error();
    interstates={...roads,source:'U.S. Census TIGERweb Transportation; interstate highways'};
   }catch{interstateError='Interstate highway layer unavailable.';}
  }
  let highways,cities,contextErrors=[];
  if(params.get('context')==='2'){
   await Promise.all([
    (async()=>{try{
     const shape=outline.features[0].geometry,rings=shape.type==='Polygon'?shape.coordinates:shape.coordinates.flat();
     const form=new URLSearchParams({f:'geojson',where:"RTTYP IN ('U','S')",geometry:JSON.stringify({rings,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPolygon',inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'NAME,RTTYP',returnGeometry:'true',outSR:'4326',geometryPrecision:'4',maxAllowableOffset:'0.005',resultRecordCount:'10000'});
     const r=await fetch('https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/1/query',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(45000)});const j=await r.json();
     if(!r.ok||j.error||j.exceededTransferLimit||!Array.isArray(j.features)||j.features.some(f=>!['LineString','MultiLineString'].includes(f.geometry?.type)))throw Error();highways=j;
    }catch{contextErrors.push('Major highways unavailable.');}})(),
    (async()=>{try{
     const j=await query(28,{f:'json',where:`STATE='${state}' AND CBSAPCI='Y'`,outFields:'NAME,GEOID,INTPTLAT,INTPTLON,AREALAND',returnGeometry:'false'});
     if(!Array.isArray(j.features))throw Error();cities=j.features.map(f=>({name:f.attributes.NAME.replace(/ (city|town|village|municipality|borough)$/i,''),geoid:f.attributes.GEOID,area:Number(f.attributes.AREALAND)||0,coordinates:[Number(f.attributes.INTPTLON),Number(f.attributes.INTPTLAT)]}));if(cities.some(c=>c.coordinates.some(n=>!Number.isFinite(n))))throw Error();
    }catch{contextErrors.push('City labels unavailable.');}})()
   ]);
  }
  const partial=interstateError||contextErrors.length;
  const response=Response.json({state,outline,counties,interstates,interstateError,highways,cities,contextErrors,source:'U.S. Census TIGERweb ACS 2024; generalized state/county outlines'},{headers:{'Cache-Control':partial?'no-store':'public, max-age=86400'}});
  if(cache&&!partial){const write=cache.put(request,response.clone());if(waitUntil)waitUntil(write);else await write;}return response;
 }catch{return Response.json({error:'State and county boundaries are unavailable. Please retry.'},{status:502,headers:{'Cache-Control':'no-store'}});}
}
