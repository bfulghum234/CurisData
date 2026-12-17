import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=process.argv[2];
if(!root)throw Error('Supply the MEPS project root.');
const source=path.join(root,'releases/national-four-income-v3.1.0');
const destination='reports/meps-county-v3.1.0';
if(fs.existsSync(destination))throw Error('Preserve the imported snapshot.');
function csv(text){
 const rows=[];let row=[],value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(value);value='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(Boolean))rows.push(row);row=[];value='';}else value+=c;}
 if(value||row.length){row.push(value);rows.push(row);}const header=rows.shift();return rows.map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]])));
}
const raw=fs.readFileSync(path.join(source,'county-specialty-estimates.csv'));
const rows=csv(raw.toString('utf8').replace(/^\uFEFF/,''));
const specialties=[...new Set(rows.map(r=>r.specialty))];
if(rows.length!==78600||specialties.length!==25)throw Error('Unexpected source coverage');
const states={};const counties=new Map();
for(const r of rows){
 if(r.model_version!=='four-income-hybrid-v3.1.0'||r.scenario!=='standard')throw Error('Wrong release/scenario');
 if(!counties.has(r.county_fips)){
  const b=fs.readFileSync(path.join(root,'runs/national-four-income-v3.1.0/completed',r.county_fips,'scenario-populations.npy'));
  const offset=b[6]===1?10+b.readUInt16LE(8):12+b.readUInt32LE(8);
  const header=b.toString('ascii',b[6]===1?10:12,offset);
  if(!header.includes("'<f8'")||!header.includes('(5, 2752)')||!header.includes('False'))throw Error('Unexpected population format');
  const profile={age:[0,0,0,0,0],sex:[0,0],race:[0,0,0,0],income:[0,0,0,0]};let total=0;
  for(let i=0;i<2752;i++){const n=b.readDoubleLE(offset+i*8),age=Math.floor(i/32);total+=n;profile.age[age<18?0:age<35?1:age<55?2:age<65?3:4]+=n;profile.sex[Math.floor(i/16)%2]+=n;profile.race[Math.floor(i/4)%4]+=n;profile.income[i%4]+=n;}
  if(Math.abs(total-Number(r.population))>0.001)throw Error('Population mismatch');
  for(const values of Object.values(profile))for(let i=0;i<values.length;i++)values[i]=values[i]/total*100;
  const county={fips:r.county_fips,name:r.county,state:r.state,population:Number(r.population),residentPopulation:Number(r.resident_population),profile,visits:[],users:[],warnings:[],quality:{status:r.demographic_input_status,reconstructed:Number(r.bg_margins_reconstructed),contextFlagged:Number(r.geography_context_flagged_tracts)}};
  if(!states[r.state])states[r.state]=[];states[r.state].push(county);counties.set(r.county_fips,county);
 }
 const c=counties.get(r.county_fips),i=specialties.indexOf(r.specialty);
 if(c.visits[i]!==undefined)throw Error('Duplicate county/specialty');
 c.visits[i]=Number(r.estimated_visits);c.users[i]=Number(r.estimated_users);c.warnings[i]=r.recent_sample_warning.toLowerCase()==='true';
}
if(counties.size!==3144||Object.values(states).some(cs=>cs.some(c=>c.visits.length!==25||c.visits.some(n=>!Number.isFinite(n)||n<0))))throw Error('Incomplete import');
fs.mkdirSync(destination,{recursive:true});
for(const [state,cs] of Object.entries(states))fs.writeFileSync(`${destination}/${state}.json`,JSON.stringify(cs.sort((a,b)=>a.name.localeCompare(b.name))));
fs.writeFileSync(`${destination}/manifest.json`,JSON.stringify({release:'four-income-hybrid-v3.1.0',acsPeriod:'2020–2024',utilizationReferenceYear:2024,specialties,states:Object.keys(states).sort(),counties:counties.size,sourceFile:'county-specialty-estimates.csv',sourceSha256:crypto.createHash('sha256').update(raw).digest('hex'),profileSource:'Saved standard scenario CNI joint population matrices; 86 ages × 2 sexes × 4 race/ethnicity × 4 poverty groups.'},null,2));
console.log(`Imported ${counties.size} counties, ${specialties.length} specialties, ${Object.keys(states).length} states/DC.`);
