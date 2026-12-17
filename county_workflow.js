(function(){
 'use strict';
 let manifest, counties=[],selected=[],state='',sequence=0,loading=false,error='',geometry=null,mapError='',selectionMessage='';
 const el=id=>document.getElementById(id),active=()=>el('report-type-select')?.value==='specialty-county';
 const stateNames={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
 const n=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'Unavailable';
 function stateUI(){
  if(!active())return;
  window.CountyPanel?.update({manifest,counties,selected,specialty:el('county-focus')?.value||''});
  el('county-map-status') && (el('county-map-status').textContent=mapError);
  const ready=!!manifest&&!loading&&!error&&selected.length>=2&&selected.length<=3;
  el('run-report-button').disabled=!ready;
  el('workflow-run-help').textContent=error|| (loading?'Loading county estimates…':!state?'Choose a state to continue.':`Select two or three counties (${selected.length} selected).${ready?' Ready to generate the comparison.':''}`);
  el('county-selection-status').textContent=error||selectionMessage||`${selected.length} of 3 counties selected · Click counties on the map or use the list.`;
  el('county-state-step').classList.toggle('is-complete',!!state&&!loading&&!error);
  el('county-selection-step').classList.toggle('is-complete',ready);
 }
 function toggleCounty(id,checked=!selected.includes(id)){
  if(!active()||loading)return;
  const county=counties.find(c=>c.fips===id);
  if(!county||county.population<=0)return;
  selectionMessage='';
  if(checked&&!selected.includes(id)){
   if(selected.length===3){selectionMessage='Three counties are already selected. Deselect one before adding another.';stateUI();return;}
   selected=[...selected,id];
  }else if(!checked)selected=selected.filter(value=>value!==id);
  render();
 }
 function render(){
  const list=el('county-overview-body');list.replaceChildren();
  if(!manifest||!counties.length){stateUI();return;}
  const i=manifest.specialties.indexOf(el('county-focus').value),b=CountyDemand.benchmark(counties,i),query=el('county-search').value.toLowerCase(),min=Number(el('county-pop-min').value)||0,max=Number(el('county-pop-max').value)||Infinity;
  const sort=el('county-sort').value,visible=counties.filter(c=>c.name.toLowerCase().includes(query)&&c.population>=min&&c.population<=max);
  visible.sort((a,z)=>sort==='name'?a.name.localeCompare(z.name):sort==='population'?z.population-a.population:sort==='visits'?z.visits[i]-a.visits[i]:z.visits[i]/z.population-a.visits[i]/a.population);
  el('county-state-baseline').textContent=`${stateNames[state]} · ${counties.length} counties · ${n(b.rate*1000,1)} ${el('county-focus').value.toLowerCase()} visits per 1,000 statewide · ${visible.length} shown`;
  for(const c of visible){const tr=document.createElement('tr'),td=document.createElement('td'),label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=selected.includes(c.fips);box.disabled=(!box.checked&&selected.length===3)||c.population<=0;box.setAttribute('aria-label',`Compare ${c.name}`);box.addEventListener('change',()=>toggleCounty(c.fips,box.checked));label.append(box,document.createTextNode(' '+c.name.replace(/, [A-Z]{2}$/, '')));td.append(label);tr.append(td);const m=CountyDemand.metrics(c,i,b);for(const value of [n(c.population),n(c.visits[i]),n(m.rate,1),n(m.index,1)]){const cell=document.createElement('td');cell.textContent=value;tr.append(cell);}list.append(tr);}
  const chips=el('county-selected');chips.replaceChildren();for(const id of selected){const c=counties.find(c=>c.fips===id),button=document.createElement('button');button.type='button';button.className='specialty-chip';button.textContent=c.name+' ×';button.setAttribute('aria-label',`Remove ${c.name}`);button.addEventListener('click',()=>toggleCounty(id,false));chips.append(button);}
  window.CountyMap?.highlight(selected);
  stateUI();
 }
 async function changeState(){const token=++sequence;state=el('county-state').value;selected=[];selectionMessage='';counties=[];geometry=null;error='';mapError='';loading=!!state;window.CountyMap?.show(null);render();if(!state)return;try{const result=await CountyDemand.load(state);if(token!==sequence)return;counties=result; if(window.CountyMap) { mapError='Loading state and county outlines…';stateUI();try{const result=await window.CountyMap.show(counties[0].fips.slice(0,2),selected);if(token!==sequence)return;geometry=result;mapError='';}catch(e){if(token!==sequence)return;mapError=e.message;}}}catch(e){if(token===sequence)error=e.message;}finally{if(token===sequence){loading=false;render();}}}
 async function activate(){
  error='';
  window.CountyMap?.enter();
  if(state&&counties.length&&window.CountyMap)window.CountyMap.show(counties[0].fips.slice(0,2),selected).then(data=>{geometry=data;}).catch(e=>{mapError=e.message;stateUI();});
  for(const id of ['location-step','trade-area-step','report-options-step'])el(id).hidden=true;
  el('county-state-step').hidden=false;el('county-selection-step').hidden=false;el('run-report-step-number').textContent='4';el('run-report-button').textContent='Run County Comparison';el('report-description').textContent='Explore every county in a state, choose a focus specialty, then compare two or three counties. Includes all 25 specialties.';
  if(!manifest){loading=true;stateUI();try{manifest=await CountyDemand.load('manifest');for(const s of manifest.states){const o=new Option(stateNames[s]||s,s);el('county-state').add(o);}for(const s of manifest.specialties)el('county-focus').add(new Option(s,s));el('county-focus').value='Dermatology';}catch(e){error=e.message;}finally{loading=false;}}
  if(active())render();
 }
 window.CountyWorkflow={activate,toggleCounty,update:stateUI,deactivate(){window.CountyPanel?.exit();window.CountyMap?.exit();for(const id of ['county-state-step','county-selection-step'])el(id).hidden=true;el('location-step').hidden=false;el('trade-area-step').hidden=false;},async generate(frame){if(loading||error)throw Error(error||'Wait for county data to load');CountyDemand.validate(counties,selected);if(window.CountyMap&&!geometry)geometry=await window.CountyMap.load(counties[0].fips.slice(0,2));frame.contentWindow.renderCountyReport({manifest,counties,geometry,selected:[...selected],specialty:el('county-focus').value,state:stateNames[state]||state});}};
 const style=document.createElement('style');style.textContent=`#county-selection-step .county-scroll{max-height:340px;overflow:auto}#county-overview{border-collapse:collapse;width:100%;font-size:11px}#county-overview td,#county-overview th{padding:8px 4px;border-bottom:1px solid #d7e8e0;text-align:right}#county-overview th:first-child,#county-overview td:first-child{text-align:left}#county-overview thead{position:sticky;top:0;background:#edf6f1}#county-overview input{width:auto;margin:0}#county-overview label{display:flex;align-items:center;gap:4px}#county-state-step select,#county-selection-step input,#county-selection-step select{max-width:100%}#county-selected{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.county-filter-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}.county-filter-row label{font-size:12px}`;document.head.append(style);
 const stateStep=document.createElement('section');stateStep.id='county-state-step';stateStep.className='search-card workflow-step';stateStep.hidden=true;stateStep.innerHTML=`<h3 class="workflow-heading"><span class="workflow-step-number">2</span><span class="workflow-heading-text">Choose a state and specialty<small>Start with all counties in a state</small></span></h3><label for="county-state">State</label><select id="county-state" class="report-type-select"><option value="">Select a state…</option></select><label for="county-focus">Focus specialty</label><select id="county-focus" class="report-type-select"></select><p class="report-description">All 25 specialties remain in the report summary.</p>`;
 const selection=document.createElement('section');selection.id='county-selection-step';selection.hidden=true;selection.className='search-card workflow-step';selection.innerHTML=`<h3 class="workflow-heading"><span class="workflow-step-number">3</span><span class="workflow-heading-text">Compare counties<small>Select two or three markets</small></span></h3><p id="county-map-status" role="status" class="report-description"></p><p id="county-state-baseline" class="report-description"></p><label for="county-search">Find a county</label><input id="county-search" type="search" placeholder="Search counties…"><div class="county-filter-row"><label>Minimum population<input id="county-pop-min" type="number" min="0" placeholder="Any"></label><label>Maximum population<input id="county-pop-max" type="number" min="0" placeholder="Any"></label></div><label for="county-sort">Sort counties</label><select id="county-sort" class="report-type-select"><option value="name">County name</option><option value="rate">Demand per resident</option><option value="visits">Annual visits</option><option value="population">Population</option></select><div id="county-selected"></div><p id="county-selection-status" role="status" aria-live="polite"></p><div class="county-scroll"><table id="county-overview"><thead><tr><th>County</th><th>Population</th><th>Visits</th><th>Per 1,000</th><th>Index</th></tr></thead><tbody id="county-overview-body"></tbody></table></div>`;
 el('location-step').before(stateStep,selection);
 el('county-state').addEventListener('change',changeState);for(const id of ['county-focus','county-sort'])el(id).addEventListener('change',render);for(const id of ['county-search','county-pop-min','county-pop-max'])el(id).addEventListener('input',render);
})();
