
mountTopbar('reports');let data,historical=[];
async function planned(){const r=await sb.from('tqr_settings').select('*').in('setting_key',['planned_receipt_per_day','planned_sts_per_day']);const m=Object.fromEntries((r.data||[]).map(x=>[x.setting_key,Number(x.setting_value)||0]));return {core:m.planned_receipt_per_day||0,sts:m.planned_sts_per_day||0}}
function daily(month,type){const [Y,M]=month.split('-').map(Number),days=new Date(Y,M,0).getDate(),a=Array(days).fill(0);data.u.filter(u=>monthOf(u.received_at)===month&&(type==='CORE'?(u.ups_type==='3X'||u.ups_type==='2X'):u.ups_type===type)).forEach(u=>a[Number(u.received_at.slice(8,10))-1]++);return a}

function dailyCompleted(month,type){
 const [Y,M]=month.split('-').map(Number),days=new Date(Y,M,0).getDate(),a=Array(days).fill(0);
 data.u
   .filter(u=>u.status==='COMPLETED'&&monthOf(u.completed_at)===month&&(!type||u.ups_type===type))
   .forEach(u=>{const day=Number(String(u.completed_at).slice(8,10));if(day>=1&&day<=days)a[day-1]++});
 return a;
}

function draw(canvas,ser,plan=0){const dpr=devicePixelRatio||1,W=Math.max(760,canvas.clientWidth)*dpr,H=280*dpr,L=50*dpr,R=18*dpr,T=28*dpr,B=36*dpr,days=ser[0].data.length,max=Math.max(5,plan,...ser.flatMap(s=>s.data)),c=canvas.getContext('2d');canvas.width=W;canvas.height=H;c.clearRect(0,0,W,H);c.fillStyle='#061827';c.fillRect(0,0,W,H);c.strokeStyle='#174660';for(let y=0;y<=max;y++){let py=T+(H-T-B)*(1-y/max);c.beginPath();c.moveTo(L,py);c.lineTo(W-R,py);c.stroke();c.fillStyle='#8fc4e2';c.font=`${10*dpr}px Arial`;c.fillText(String(y),12*dpr,py+3*dpr)}const X=i=>L+i/(days-1)*(W-L-R),Y=v=>T+(H-T-B)*(1-v/max),cols=['#20d8ff','#1fe58f'];if(plan){c.setLineDash([8*dpr,6*dpr]);c.strokeStyle='#49b9ff';c.lineWidth=2*dpr;c.beginPath();for(let i=0;i<days;i++){i?c.lineTo(X(i),Y(plan)):c.moveTo(X(i),Y(plan))}c.stroke();c.setLineDash([])}ser.forEach((s,j)=>{c.strokeStyle=cols[j%cols.length];c.lineWidth=2.8*dpr;c.beginPath();s.data.forEach((v,i)=>i?c.lineTo(X(i),Y(v)):c.moveTo(X(i),Y(v)));c.stroke();s.data.forEach((v,i)=>{c.beginPath();c.fillStyle=cols[j%cols.length];c.arc(X(i),Y(v),3*dpr,0,Math.PI*2);c.fill()});c.fillStyle=cols[j%cols.length];c.fillText(s.name,L+j*90*dpr,14*dpr)});c.fillStyle='#8fc4e2';let step=Math.ceil(days/15);for(let i=0;i<days;i+=step)c.fillText(String(i+1),X(i)-3*dpr,H-10*dpr)}
async function matrix(month,plans){
 const [Y,M]=month.split('-').map(Number),days=new Date(Y,M,0).getDate(),c3=daily(month,'3X'),c2=daily(month,'2X'),sts=daily(month,'STS'),dates=Array.from({length:days},(_,i)=>String(i+1).padStart(2,'0')+'-'+new Date(Y,M-1).toLocaleString('en',{month:'short'})),corePlan=Number(plans.core)||0,stsPlan=Number(plans.sts)||0,ideal=Array.from({length:days},(_,i)=>new Date(Y,M-1,i+1).getDay()===0?0:corePlan+stsPlan),coreIdeal=Array.from({length:days},(_,i)=>new Date(Y,M-1,i+1).getDay()===0?0:corePlan),stsIdeal=Array.from({length:days},(_,i)=>new Date(Y,M-1,i+1).getDay()===0?0:stsPlan),core=c3.map((v,i)=>v+c2[i]),total=core.map((v,i)=>v+sts[i]),completed=dailyCompleted(month),c3Completed=dailyCompleted(month,'3X'),c2Completed=dailyCompleted(month,'2X'),stsCompleted=dailyCompleted(month,'STS'),gap=total.map((v,i)=>v-ideal[i]),row=(n,v,c='')=>`<tr class="${c}"><th>${n}</th>${v.map(x=>`<td>${x}</td>`).join('')}</tr>`;
 const rr=await sb.from('tqr_gap_reasons').select('*').eq('active',true).order('reason_code'),reasons=rr.data||[],sr=await sb.from('tqr_daily_gap_reason').select('*').eq('month_start',month+'-01'),saved=Object.fromEntries((sr.data||[]).map(x=>[x.day_of_month,x.reason_code]));
 const reasonRow=`<tr class="reason-row"><th>Gap Reason</th>${Array.from({length:days},(_,i)=>`<td><select onchange="saveGapReason(${i+1},this.value)"><option value="">—</option>${reasons.map(r=>`<option value="${r.reason_code}" ${saved[i+1]===r.reason_code?'selected':''}>${r.reason_code}</option>`).join('')}</select></td>`).join('')}</tr>`;
 $('#dailyMatrix').innerHTML=`<tr><th>Date</th>${dates.map(d=>`<th>${d}</th>`).join('')}</tr>${row('Core Plan (3X+2X)',coreIdeal)}${row('STS Plan',stsIdeal)}${row('Ideal Capacity',ideal)}${row('3X Received',c3)}${row('2X Received',c2)}${row('STS Received',sts)}${row('Total Received',total)}${row('3X Completed',c3Completed,'completed-row')}${row('2X Completed',c2Completed,'completed-row')}${row('STS Completed',stsCompleted,'completed-row')}${row('Total Completed',completed,'completed-row total-completed-row')}${row('GAP',gap,'gap-row')}${reasonRow}`;$('#reasonLegend').innerHTML=reasons.map(r=>`<span><b>${esc(r.reason_code)}</b> — ${esc(r.reason_text)}</span>`).join('');const received=total.reduce((a,b)=>a+b,0),idealTotal=ideal.reduce((a,b)=>a+b,0),met=total.filter((v,i)=>ideal[i]>0&&v>=ideal[i]).length;$('#summaryCards').innerHTML=[['MONTHLY IDEAL CAPACITY',idealTotal],['RECEIVED FOR TESTING',received],['NET GAP',received-idealTotal],['DAYS MET TARGET',met]].map(x=>`<div class="summary-card"><span>${x[0]}</span><b>${x[1]}</b></div>`).join('');window._reportMonth=month;
}
function renderHistory(){
 const y=Number($('#historyYear').value),months=Array.from({length:12},(_,i)=>`${y}-${String(i+1).padStart(2,'0')}`);
 $('#historySummary').innerHTML=months.map(m=>{
   const rows=historical.filter(x=>monthOf(x.month_start)===m);
   const c3=counts(data,'3X',m),c2=counts(data,'2X',m),cs=counts(data,'STS',m);
   const fmt=c=>`${Number(c.target||0)}/${Number(c.received||0)}/${Number(c.completed||0)}`;
   const tot=Number(c3.completed||0)+Number(c2.completed||0)+Number(cs.completed||0);
   return `<tr>
     <td>${new Date(m+'-01').toLocaleString('en',{month:'short'})}</td>
     <td>${fmt(c3)}</td>
     <td>${fmt(c2)}</td>
     <td>${fmt(cs)}</td>
     <td>${tot}</td>
     <td>${esc(rows[0]?.notes||'')}</td>
   </tr>`;
 }).join('');
}
async function render(){data=await loadCore();const hr=await sb.from('tqr_historical_months').select('*').order('month_start');historical=hr.data||[];const m=$('#reportMonth').value||ym(),p=await planned();draw($('#chartCore'),[{name:'3X + 2X',data:daily(m,'CORE')}],p.core);draw($('#chartSts'),[{name:'STS',data:daily(m,'STS')}],p.sts);await matrix(m,p);const years=[...new Set([new Date().getFullYear(),...historical.map(x=>Number(x.month_start.slice(0,4)))])].sort((a,b)=>b-a);$('#historyYear').innerHTML=years.map(y=>`<option>${y}</option>`).join('');renderHistory()}
$('#reportMonth').value=ym();$('#reportMonth').onchange=render;$('#historyYear').onchange=renderHistory;$('#copyTable').onclick=async()=>{try{await navigator.clipboard.writeText($('#dailyMatrix').innerText);showToast('Table copied')}catch{showToast('Copy blocked by browser')}};render().catch(e=>showToast(e.message));window.addEventListener('resize',()=>data&&render());

async function saveGapReason(day,reason_code){const month_start=(window._reportMonth||$('#reportMonth').value||ym())+'-01';if(!reason_code){await sb.from('tqr_daily_gap_reason').delete().eq('month_start',month_start).eq('day_of_month',day);return}const r=await sb.from('tqr_daily_gap_reason').upsert({month_start,day_of_month:day,reason_code},{onConflict:'month_start,day_of_month'});if(r.error)showToast(r.error.message)}window.saveGapReason=saveGapReason;startPolling('reports',()=>render().catch(()=>{}),4000);
