/* v6.14.55 — authenticated engineer / admin Active UPS read-only stage timeline. */
mountTopbar('active');
let activeAuthorized=false, activeBusy=false;
const ACTIVE_STAGE_SETS={
 '3X':[
  ['LV','lv_passed','lv_passed_at',/(^|\b)LV(\b|\s|\/)/i],
  ['Hi-Pot','hipot_passed','hipot_passed_at',/\bHI[\s_-]?POT\b|\bHIP[\s_-]?POT\b/i],
  ['HV','hv_passed','hv_passed_at',/\bHV\b/i],
  ['Core HR','core_heatrun_passed','core_heatrun_passed_at',/CORE\s*HEATRUN/i],
  ['Booster 1','booster_1_passed','booster_1_passed_at',/BOOSTER[\s_\-]*1/i],
  ['Booster 2','booster_2_passed','booster_2_passed_at',/BOOSTER[\s_\-]*2/i],
  ['Booster 3','booster_3_passed','booster_3_passed_at',/BOOSTER[\s_\-]*3/i],
  ['480V / Save','parameters_480v_saved','parameters_480v_saved_at',/480V|PARAMETERS/i]
 ],
 '2X':[
  ['LV','lv_passed','lv_passed_at',/(^|\b)LV(\b|\s|\/)/i],
  ['Hi-Pot','hipot_passed','hipot_passed_at',/\bHI[\s_-]?POT\b|\bHIP[\s_-]?POT\b/i],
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
/* v6.14.45 — separate creator and approver audit for timed heatrun stages. */
function activeHistoryMatch(history,regex,passedAt){
  const cutoff=passedAt?new Date(passedAt).getTime():NaN;
  const candidates=history.filter(h=>tqrIsActualUpdateEvent(h)&&regex.test(String(h.stage||''))&&
    (/PASS|SAVE|COMPLETE/i.test(String(h.result||'')+' '+String(h.action||''))));
  if(!candidates.length)return null;
  if(Number.isFinite(cutoff))candidates.sort((a,b)=>Math.abs(new Date(a.created_at).getTime()-cutoff)-Math.abs(new Date(b.created_at).getTime()-cutoff));
  else candidates.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  return candidates[0]||null;
}
function activeStageEvent(history,regex,kind,stamp){
  // A HEATRUN START and HEATRUN PASS can be performed by different logged-in engineers.
  const target=stamp?new Date(stamp).getTime():NaN;
  const hits=history.filter(h=>{
    if(!tqrIsActualUpdateEvent(h)||!regex.test(String(h.stage||'')))return false;
    const action=String(h.action||'').toUpperCase(),result=String(h.result||'').toUpperCase();
    return kind==='start' ? (/START|BEGIN|IN_PROGRESS/.test(action+' '+result)&&!/PASS|COMPLETE/.test(action+' '+result))
      : (/PASS|SAVE|COMPLETE/.test(action+' '+result)&&!/IN_PROGRESS/.test(result));
  });
  if(!hits.length)return null;
  if(Number.isFinite(target))hits.sort((x,y)=>{
    const dx=Math.abs(new Date(x.created_at).getTime()-target),dy=Math.abs(new Date(y.created_at).getTime()-target);
    return dx-dy;
  });
  else hits.sort((x,y)=>new Date(y.created_at)-new Date(x.created_at));
  return hits[0]||null;
}
function activeStamp(iso){if(!iso)return '';const t=new Date(iso);return Number.isNaN(t.getTime())?'':t.toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});}
function activeStageCell(stage,st,history){
  const [title,field,dateField,matcher]=stage;
  const isPassed=st?.[field]===true;
  const startedField=field.replace('_passed','_started');
  const startAt=st?.[startedField.replace('_started','_started_at')]||null;
  const passAt=st?.[dateField]||null;
  const started=(!isPassed && st?.[startedField]===true);
  const isHeat=/^core_heatrun_|^booster_[123]_/.test(field)||(title==='STS HR');
  const beginEvent=activeStageEvent(history,matcher,'start',startAt);
  const passEvent=isPassed?activeStageEvent(history,matcher,'pass',passAt):null;
  const state=isPassed?'passed':started?'progress':'pending';
  const unknown='Engineer not recorded';
  const starter=String(beginEvent?.engineer_name||'').trim()||unknown;
  const approver=String(passEvent?.engineer_name||'').trim()||unknown;
  const startedTime=activeStamp(beginEvent?.created_at||startAt);
  const passedTime=activeStamp(passEvent?.created_at||passAt);
  let who='',time='';
  if(isHeat&&(isPassed||started)){
    who=isPassed
      ? `<span class="as-audit-label">Start:</span> ${esc(starter)} <span class="as-audit-slash">/</span> <span class="as-audit-label">Pass:</span> ${esc(approver)}`
      : `<span class="as-audit-label">Started by:</span> ${esc(starter)}`;
    time=isPassed
      ? `<span class="as-audit-time">${esc(startedTime||'Time not recorded')}</span><span class="as-audit-slash"> / </span><span class="as-audit-time">${esc(passedTime||'Time not recorded')}</span>`
      : esc(startedTime||'Time not recorded');
  }else if(isPassed){
    const event=passEvent||activeHistoryMatch(history,matcher,passAt);
    who=esc(String(event?.engineer_name||'').trim()||unknown);
    time=esc(activeStamp(event?.created_at||passAt)||'Time not recorded');
  }else if(started){
    who=esc(starter);
    time=esc(startedTime||'Time not recorded');
  }else{who='Pending';}
  return `<div class="active-stage ${state} ${isHeat?'active-heat-stage':''}" title="${esc(title)}: ${state}">
    <span class="as-engineer">${who}</span>
    <span class="as-title"><i>${isPassed?'✓':started?'◷':'○'}</i>${esc(title)}</span>
    <span class="as-time">${time}</span>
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
   // All signed-in Testing Engineers can inspect the read-only stage timeline.
   // This page intentionally contains no stock-transfer or admin controls.
   const saved=tqrGetSavedLogin();
   if(!saved?.session_token){
    const body=document.querySelector('#activeBody');
    if(body)body.innerHTML='<tr><td colspan="5">Engineer login required to view Active UPS.</td></tr>';
    return;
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

// Refresh this page after an engineer signs in without needing to reopen the tab.
window.addEventListener('tqr-auth-session-updated',()=>{if(tqrGetSavedLogin()?.session_token)boot();});
