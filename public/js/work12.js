'use strict';
const work12=(()=>{
 const labels={all:'Semua',active:'Aktif',late:'Terlambat',today:'Hari ini',week:'7 hari',missing:'Tanpa PIC',undated:'Tanpa tenggat',review:'Periksa berkas'};
 function match(values,q){
   const text=values.join(' ').toLowerCase();
   return q.trim().toLowerCase().split(/\s+/).every(term=>text.includes(term));
 }
 function groups(rows,day,q,pic,status){
   const end=new Date(day+'T00:00:00Z');
   end.setUTCDate(end.getUTCDate()+6);
   const through=end.toISOString().slice(0,10);
   const all=rows.filter(o=>(!pic||String(o.pic_id)===pic)&&(!status||o.status===status)&&match([o.code,o.client,o.partner,o.services,o.pic,o.step],q));
   const active=all.filter(o=>o.status!=='completed');
   return {all,active,late:active.filter(o=>o.due_at&&o.due_at<day),today:active.filter(o=>o.due_at===day),
     week:active.filter(o=>o.due_at>=day&&o.due_at<=through),missing:active.filter(o=>!o.pic_id),
     undated:active.filter(o=>!o.due_at),review:all.filter(o=>o.review>0)};
 }
 function csv(rows,states){
   const cell=value=>{
     let s=String(value??'').replace(/[\r\n\t]/g,' ');
     if(/^\s*[=+@-]/.test(s))s="'"+s;
     return '"'+s.replaceAll('"','""')+'"';
   };
   return '\uFEFF'+[['Pesanan','Klien','Layanan','PIC','Status','Tenggat','Progres (%)','Tahap','Perlu diperiksa','Berkas kurang'],
     ...rows.map(o=>[o.code,o.client,o.services,o.pic,states[o.status],o.due_at,o.percent,o.step,o.review,o.missing.join(', ')])]
     .map(row=>row.map(cell).join(',')).join('\r\n');
 }
 function save(content,name){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
   a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function panel(staff,user,states){
   return `<section class="card ops12">
    <div class="filters12"><input class="inp" type="search" id="boardQuery" aria-label="Cari pesanan" placeholder="Cari klien, layanan, tahap, nomor…">
    <select class="inp" id="person12" aria-label="Penanggung jawab"><option value="">Semua PIC</option><option value="${Number(user.id)}">Tugas saya</option>${staff.filter(s=>s.id!==user.id).map(s=>`<option value="${Number(s.id)}">${esc(s.name)}</option>`).join('')}</select>
    <select class="inp" id="status12" aria-label="Status pesanan"><option value="">Semua status</option>${Object.entries(states).map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select>
    <button class="btn ghost sm" id="clear12">Atur ulang</button></div>
    <div class="chips12">${Object.entries(labels).map(([k,l])=>`<button data-scope12="${k}">${l}<b></b></button>`).join('')}</div>
    <div class="filters12"><span role="status" id="count12"></span>
    <button class="btn ghost sm" id="list12">Daftar tenggat</button><button class="btn gold sm" id="export12">Unduh CSV</button></div></section>`;
 }
 function list(rows,day,states,manage){
   return [...rows].sort((a,b)=>Number(a.status==='completed')-Number(b.status==='completed')||(a.due_at||'9999').localeCompare(b.due_at||'9999')).map(o=>
    `<article class="card item12" data-order="${o.id}"><div><a href="#/admin/orders/${o.id}"><strong>${esc(o.client)}</strong> · ${esc(o.code)}</a><small>${esc(o.services)}</small></div>
    <div>${esc(o.pic||'Tanpa PIC')}<small>${states[o.status]} · ${o.percent}%</small></div>
    <div><span class="chip ${o.due_at&&o.due_at<day&&o.status!=='completed'?'red':'gray'}">${o.due_at?esc(o.due_at):'Tanpa tenggat'}</span></div>
    ${manage?`<button class="btn ghost sm" data-assign="${o.id}">Atur PIC</button>`:''}</article>`).join('');
 }
 return {groups,match,csv,save,panel,list};
})();
if(typeof module!=='undefined')module.exports=work12;
