/* v6.14.44 — Admin-only Active UPS stage timeline. No stage updates happen on this page. */
mountTopbar('active');
let activeAuthorized=false, activeBusy=false;
const ACTIVE_STAGE_SETS={
 '3X':[
  ['LV','lv_passed','lv_passed_at',/(^|\b)LV(\b|\s|\/)/i],
  ['Hi-Pot','hipot_passed','hipot_passed_at',/HIP[\s-]?POT/i],
  ['HV','hv_passed','hv_passed_at',/\bHV\b/i],
  ['Core HR','core_heatrun_passed','core_heatrun_passed_at',/CORE\s*HEATRUN/i],
  ['Booster 1','booster_1_passed','booster_1_passed_at',/BOOSTER[\s_\-]*1/i],
  ['Booster 2','booster_2_passed','booster_2_passed_at',/BOOSTER[\s_\-]*2/i],
  ['Booster 3','booster_3_passed','booster_3_passed_at',/BOOSTER[\s_\-]*3/i],
  ['480V / Save','parameters_480v_saved','parameters_480v_saved_at',/480V|PARAMETERS/i]
 ],
 '2X':[
  ['LV','lv_passed','lv_passed_at',/(^|\b)LV(\b|\s|\/)/i],
  ['Hi-Pot','hipot_passed','hipot_passed_at',/HIP[\s-]?POT/i],
  ['HV','hv_passed','hv_passed_at',/\bHV\b/i],
  ['Core HR','core_heatrun_passed','core_heatrun_passed_at',/CORE\s*HEATRUN/i],
  ['Booster 1','booster_1_passed','booster_1_passed_at',/BOOSTER[\s_\-]*1/i],
  ['Booster 2','booster_2_passed','booster_2_passed_at',/BOOSTER[\s_\-]*2/i],
  ['480V / Save','parameters_480v_saved','parameters_480v_saved_at',/480V|PARAMETERS/i]
 ],
 'STS':[
  ['STS Test','hv_passed','hv_passed_at',/STS\s*TEST/i],
  ['STS HR','core_heatrun_passed','core_heatrun_passed_at',/STS\s*HEATRUN/i],
  ['480V / Save','parameters_480v_saved','parameters_480v_saved_at',/480V|PARAMETERS/i]
 ]
};
function activeHistoryMatch(history,regex,passedAt){
  const cutoff=passedAt?new Date(passedAt).getTime():null;
  const candidates=history.filter(h=>tqrIsActualUpdateEvent(h)&&regex.test(String(h.stage||''))&&
    (/PASS|SAVE|COMPLETE/i.test(String(h.result||'')+' '+String(h.action||''))));
  if(!candidates.length)return null;
  if(Number.isFinite(cutoff))candidates.sort((a,b)=>Math.abs(new Date(a.created_at).getTime()-cutoff)-Math.abs(new Date(b.created_at).getTime()-cutoff));
  else candidates.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  return candidates[0]||null;
}
function activeStamp(iso){if(!iso)return '';const t=new Date(iso);return Number.isNaN(t.getTime())?'':t.toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});}
function activeStageCell(stage,st,history){
  const [title,field,dateField,matcher]=stage;
  const isPassed=st?.[field]===true;
  const passAt=st?.[dateField]||null;
  const started=(!isPassed && (st?.[field.replace('_passed','_started')]===true));
  const event=isPassed?activeHistoryMatch(history,matcher,passAt):null;
  const engineer=isPassed?String(event?.engineer_name||'').trim():'';
  const time=isPassed?activeStamp(event?.created_at||passAt):'';
  const state=isPassed?'passed':started?'progress':'pending';
  return `<div class="active-stage ${state}" title="${esc(title)}: ${state}">
    <span class="as-engineer">${isPassed?esc(engineer||'Engineer not recorded'):started?'In progress':'Pending'}</span>
    <span class="as-title"><i>${isPassed?'✓':started?'◷':'○'}</i>${esc(title)}</span>
    <span class="as-time">${esc(time|| (isPassed?'Time not recorded':''))}</span>
  </div>`;
}
function activeTimeline(u,st,history){
  if(u.status==='RECEIVED')return '<div class="active-waiting"><b>Waiting for Testing</b><small>Serial assigned · Testing not started</small></div>';
  const stages=ACTIVE_STAGE_SETS[u.ups_type]||ACTIVE_STAGE_SETS['2X'];
  const pass=stages.filter(v=>st?.[v[1]]===true).length;
  return `<div class="active-timeline" role="group" aria-label="${esc(u.ups_type)} testing progress: ${pass} of ${stages.length} stages passed">
    ${stages.map(v=>activeStageCell(v,st,history)).join('')}
    <span class="active-stage-ratio">${pass}/${stages.length}</span>
  </div>`;
}
async function activeLoad(){
 const [ur,or,br,sr]=await Promise.all([
  sb.from('tqr_units').select('id,qr_code,serial_number,ups_type,status,received_at,current_stage,faulted').in('status',['UNDER_TESTING','RECEIVED']).order('received_at',{ascending:false}),
  sb.from('tqr_bay_occupancy').select('unit_id,bay_id,section,released_at').is('released_at',null),
  sb.from('tqr_bays').select('id,bay_name,bay_kind'),
  sb.from('tqr_stage_state').select('*')
 ]);
 for(const r of [ur,or,br,sr])if(r.error)throw r.error;
 const units=ur.data||[], ids=units.map(u=>u.id), hist=[];
 // Audit history queried ONLY for active unit IDs; avoid pulling all historical UPS events.
 for(let i=0;i<ids.length;i+=80){
  const r=await sb.from('tqr_stage_history').select('unit_id,stage,action,result,engineer_name,created_at').in('unit_id',ids.slice(i,i+80)).order('created_at',{ascending:false}).limit(1000);
  if(r.error)throw r.error;
  hist.push(...(r.data||[]));
 }
 return {units,occupancy:or.data||[],bays:br.data||[],states:sr.data||[],history:hist};
}
async function boot(){
 if(activeBusy)return;
 activeBusy=true;
 try{
  if(!activeAuthorized){
   const admin=await tqrRequireAdmin(false);
   if(!admin){
    document.querySelector('main')?.classList.add('active-locked');
    const body=document.querySelector('#activeBody');if(body)body.innerHTML='<tr><td colspan="5">Admin Manager login required to view Active UPS.</td></tr>';
    const url=new URL('index.html',location.href);url.searchParams.set('view','testing');
    location.replace(url.toString());return;
   }
   activeAuthorized=true;
  }
  const d=await activeLoad();
  const head=document.querySelector('.table thead tr');
  if(head)head.innerHTML='<th>Serial</th><th>Type</th><th>Stage Progress · Engineer · Updated At</th><th>Bay</th><th>Received</th>';
  const bmap=new Map(d.bays.map(b=>[String(b.id),b]));
  const omap=new Map(d.occupancy.map(o=>[String(o.unit_id),o]));
  const smap=new Map(d.states.map(st=>[String(st.unit_id),st]));
  const hmap=new Map();
  d.history.forEach(h=>{const k=String(h.unit_id);if(!hmap.has(k))hmap.set(k,[]);hmap.get(k).push(h)});
  $('#activeBody').innerHTML=d.units.map(u=>{
   const o=omap.get(String(u.id)),b=bmap.get(String(o?.bay_id));
   const bay=b?.bay_name||'—';
   return `<tr><td><a class="serial-link" href="scan.html?qr=${encodeURIComponent(u.qr_code)}"><span class="${faultSerialClass(u)}">${esc(fullSerial(u)||u.qr_code)}</span></a></td>
     <td>${esc(u.ups_type)}</td>
     <td>${activeTimeline(u,smap.get(String(u.id)),hmap.get(String(u.id))||[])}</td>
     <td>${esc(bay)}</td><td class="active-received">${esc(activeStamp(u.received_at))}</td></tr>`;
  }).join('')||'<tr><td colspan="5">No active UPS.</td></tr>';
 }catch(e){showToast(e.message||'Failed to load Active UPS')}finally{activeBusy=false}
}
boot();
realtimeWatch('active',['tqr_units','tqr_stage_state','tqr_bay_occupancy','tqr_stage_history'],()=>boot());
startPolling('active',()=>boot(),60000);
