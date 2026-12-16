'use strict';
Object.assign(MENU,{
 tasks:['','Tugas tim','Perencanaan'],schedule:['','Kalender & Gantt','Perencanaan'],
 team:['','Diskusi tim','Kolaborasi'],channels:['','Integrasi','Kendali'],
 account:['','Profil & keamanan','Akun'],'m-account':['','Profil & keamanan','Akun'],'c-account':['','Profil & keamanan','Akun']
});
Object.assign(navIcons,{tasks:'columns',schedule:'history',team:'comments',channels:'globe',account:'users'});
const action9=(key,title,primary=false)=>`<button type="button" class="btn ${primary?'gold':'ghost'} sm" data-do="${key}">${esc(title)}</button>`;
const option9=(v,l,selected)=>`<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(l)}</option>`;
const send9=(path,body)=>api('/api/'+path,{method:'POST',body});
const safe9=fn=>async e=>{try{await fn(e)}catch(ex){err(ex)}};
const allowed9=m=>BOOT.menus.includes(m);
const manager9=()=>['owner','admin'].includes(BOOT.user.role);
$('#allApps').onclick=()=>{
 const host=drawer('Semua menu',`<div class="tiles9">${BOOT.menus.map(m=>`<button data-dest="${m}"><i class="las la-${navIcons[m.replace(/^[cm]-/,'')]||'columns'}"></i>${esc(MENU[m][1])}</button>`).join('')}</div>`);
 host.querySelectorAll('[data-dest]').forEach(b=>b.onclick=()=>{closeDrawer();go(b.dataset.dest)});
};
PAGES.account=PAGES['c-account']=PAGES['m-account']=async v=>{
 const user=await api('/api/account');
 v.innerHTML=head('Profil & keamanan','Perubahan hanya berlaku untuk akun Anda.')+`<div class="grid2"><section class="card identity9"><div class="avatar">${esc(initials(user.name))}</div><h2>${esc(user.name)}</h2><p>${esc(user.email)}</p><span class="chip blue">${esc(ROLE_LABEL[user.role])}</span><p><button class="btn ghost sm" id="lock9">Kunci dan keluar</button></p></section>
 <form id="account9" class="card form"><h3>Informasi akun</h3>
 <label>Nama<input required class="inp" name="name" maxlength="90" value="${esc(user.name)}"></label>
 <label>Telepon<input class="inp" name="phone" value="${esc(user.phone||'')}"></label>
 <label>Kata sandi baru (opsional)<input type="password" autocomplete="new-password" class="inp" name="password" minlength="12" placeholder="Minimal 12 karakter"></label>
 <label>Kata sandi saat ini<input required class="inp" type="password" autocomplete="current-password" name="current"></label>
 <button class="btn gold">Simpan perubahan</button></form></div>`;
 $('#account9').onsubmit=safe9(async e=>{e.preventDefault();await send9('account',Object.fromEntries(new FormData(e.target)));location.reload()});
 $('#lock9').onclick=safe9(async()=>{await send9('auth/logout',{});location.replace('/login?locked=1&portal='+(['klien','mitra'].includes(user.role)?user.role:'tim'))});
};
PAGES.channels=async v=>{
 v.innerHTML=head('Pusat integrasi','Kelola kanal pengiriman, pembayaran dan riwayat koneksi.')+'<div id="hub9"></div>';
 await integrations($('#hub9'));
 const logs=await api('/api/deliveries');
 if(!$('#hub9'))return;
 $('#hub9').insertAdjacentHTML('afterend','<section class="card"><h3>Pengiriman email dan WhatsApp</h3><p class="sub">500 percobaan terbaru. Status dari penyedia belum menjamin pesan dibaca.</p><div id="dispatch9"></div></section>');
 table($('#dispatch9'),{id:'dispatch9',rows:logs,filters:[{key:'channel',label:'Kanal',options:[{v:'mailketing',l:'Email'},{v:'starsender',l:'WhatsApp'}]}],cols:[{key:'at',label:'Waktu',render:r=>dtt(r.at)},{key:'channel',label:'Kanal'},{key:'recipient',label:'Nama akun'},{key:'state',label:'Status'}]});
};
async function notes9(host,kind,id){
 const path='notes/'+kind+'/'+id;
 host.innerHTML=`<div class="thread9"></div><form class="compose9"><textarea aria-label="Isi pesan" class="inp" maxlength="1500" required placeholder="${kind==='team'?'Pesan untuk seluruh tim internal':'Ringkasan komunikasi, kanal dan tindak lanjut'}"></textarea><button class="btn gold sm">${kind==='team'?'Kirim':'Catat'}</button></form>`;
 const pane=host.querySelector('.thread9'),form=host.querySelector('form');
 let last=-1;
 const refresh=async()=>{
  const rows=await api('/api/'+path);
  const key=rows.at(-1)?.id||0;if(key<=last)return;last=key;
  pane.innerHTML=rows.map(x=>`<article><b>${esc(x.name)}</b> <small>${dtt(x.at)}</small><p>${esc(x.body)}</p></article>`).join('')||'<p class="sub">Belum ada catatan.</p>';
  pane.scrollTop=pane.scrollHeight;
 };
 form.onsubmit=safe9(async e=>{e.preventDefault();const box=form.querySelector('textarea');form.querySelector('button').disabled=true;try{await send9(path,{message:box.value});box.value='';await refresh()}finally{form.querySelector('button').disabled=false}});
 await refresh();
 if(kind==='team'){
  const timer=setInterval(()=>{if(!pane.isConnected)clearInterval(timer);else if(!document.hidden)refresh().catch(()=>clearInterval(timer))},12000);
 }
}
function openNotes(kind,id,name){const host=drawer('Komunikasi · '+name,'<div id="notes9"></div>');notes9(host.firstElementChild,kind,id).catch(err)}
PAGES.team=async v=>{
 v.innerHTML=head('Diskusi tim','Ruang internal bersama seluruh staf. Menampilkan 100 pesan terakhir.')+'<section class="card" id="team9"></section>';
 await notes9($('#team9'),'team',0);
};
async function pulsePIH(v){
 const panel=document.createElement('section');panel.className='card pulse9';
 v.querySelector('.kpis').after(panel);
 panel.innerHTML=`<div class="line9"><h3>Omzet pesanan per hari</h3><input type="month" class="inp" aria-label="Bulan analisis">${BOOT.user.role==='owner'?action9('target','Atur target'):''}</div><div class="pulseContent"></div>`;
 const picker=panel.querySelector('input'),out=panel.lastElementChild;
 let serial=0;
 const update=async()=>{
  const ticket=++serial,d=await api('/api/pulse?month='+encodeURIComponent(picker.value));if(ticket!==serial)return;
  picker.value=d.month;
  const sum=d.orders.reduce((s,o)=>s+o.value,0),peak=Math.max(...d.orders.map(o=>o.value),1);
  const days=new Date(...d.month.split('-').map(Number),0).getDate();
  const ratio=d.target?Math.round(100*sum/d.target):0;
  out.innerHTML=`<div class="grid2"><div><h2>${money(sum)}</h2><small>${d.target?ratio+'% dari '+money(d.target):'Target belum ditetapkan'} · ${d.clients} klien baru</small>
  <div class="bars9">${Array.from({length:days},(_,i)=>{
   const o=d.orders.find(x=>Number(x.day.slice(-2))===i+1);
   return `<button aria-label="Tanggal ${i+1}, ${money(o?.value||0)}" data-tip="${i+1} · ${o?.n||0} pesanan · ${money(o?.value||0)}" style="height:${Math.max(4,100*(o?.value||0)/peak)}%" class="${o?'has':''}"></button>`
  }).join('')}</div><p class="hint9" aria-live="polite">Pilih batang untuk melihat nilai harian.</p></div>
  <div><h3>Penyelesaian per PIC</h3><p class="sub">Berdasarkan bulan masuk pesanan, di luar pembatalan.</p>${d.staff.map(s=>`<div class="line9"><b>${esc(s.name)}</b><span>${s.done} / ${s.n} selesai</span></div>${progress(Math.round(100*s.done/s.n))}`).join('')||'<p>Belum ada pesanan bulan ini.</p>'}</div></div>`;
  if(d.deadlines.length)out.insertAdjacentHTML('beforeend',`<div class="line9"><b>Tenggat pesanan aktif</b>${d.deadlines.map(o=>`<a href="#/admin/orders/${o.id}" class="chip ${o.due_at<d.day?'red':'blue'}">${esc(o.code)} · ${dt(o.due_at)}</a>`).join('')}</div>`);
  out.querySelectorAll('[data-tip]').forEach(b=>b.onfocus=b.onmouseenter=b.onclick=()=>out.querySelector('.hint9').textContent=b.dataset.tip);
  const change=panel.querySelector('[data-do=target]');
  if(change)change.onclick=()=>formDrawer('Target '+d.month,[{name:'target',type:'number',min:0,required:true,label:'Omzet pesanan (Rp)'}],d,async x=>{await send9('pulse',{month:d.month,target:Number(x.target)});await update()});
 };
 picker.onchange=safe9(update);await update();
}
const taskStates=['Baru','Berjalan','Selesai'];
async function editTask9(t={},day){
 const {staff,day:today}=await api('/api/tasks');
 const opts=xs=>xs.map(x=>({v:x,l:x}));
 const people=staff.filter(x=>manager9()||x.id===BOOT.user.id);
 const fields=[
  {name:'title',label:'Judul tugas',required:true},
  {name:'assignee',label:'PIC',type:'select',options:people.map(x=>({v:x.id,l:x.name}))},
  {name:'due',type:'date',label:'Tenggat',required:true},
  {name:'priority',type:'select',label:'Prioritas',options:opts(['Biasa','Tinggi','Mendesak'])},
  {name:'status',type:'select',label:'Tahap',options:opts(taskStates)},
  {name:'list',type:'textarea',label:'Subtugas baru',hint:'Satu baris per subtugas.'}
 ];
 formDrawer(t.id?'Perbarui tugas':'Tugas baru',fields,{assignee:BOOT.user.id,due:day||today,...t},async x=>{
   const steps=(t.steps||[]).flatMap((s,i)=>$('#keep'+i).checked?[{text:s.text,done:$('#done'+i).checked}]:[]);
   for(const text of x.list.split('\n').map(x=>x.trim()).filter(Boolean))steps.push({text,done:false});
   await send9('tasks',{...t,...x,steps,assignee:Number(x.assignee)});ok('Tugas tersimpan');render();
 });
 if(t.steps?.length)$('#dForm').insertAdjacentHTML('beforeend',`<div><h4>Subtugas</h4>${t.steps.map((s,i)=>`<div class="line9"><label><input type="checkbox" id="done${i}" ${s.done?'checked':''}> ${esc(s.text)}</label><label><input type="checkbox" id="keep${i}" checked> Simpan</label></div>`).join('')}</div>`);
}
function drag9(root,move){
 let current;
 root.querySelectorAll('[draggable=true]').forEach(c=>{
  c.ondragstart=e=>{current=c.dataset.key;e.dataTransfer.setData('text/plain',current)};
  c.ondragend=()=>{current=null;root.querySelectorAll('.drop9').forEach(x=>x.classList.remove('drop9'))};
 });
 root.querySelectorAll('[data-lane]').forEach(l=>{
  l.ondragover=e=>{if(current){e.preventDefault();l.classList.add('drop9')}};
  l.ondragleave=e=>{if(!l.contains(e.relatedTarget))l.classList.remove('drop9')};
  l.ondrop=safe9(async e=>{e.preventDefault();l.classList.remove('drop9');if(current)await move(Number(current),l.dataset.lane)});
 });
}
PAGES.tasks=async v=>{
 const {tasks,day,staff}=await api('/api/tasks');
 v.innerHTML=head('Tugas tim','Pilih ringkasan untuk menyaring papan. Rentang 7 hari mencakup hari ini dan enam hari berikutnya.',action9('new','＋ Tugas baru',true))+`
 <div class="focus10" id="period10"></div>
 <div class="focus10">
 <input class="inp" placeholder="Cari tugas, PIC, pesanan…" aria-label="Cari tugas">
 <select class="inp" aria-label="PIC"><option value="">Semua PIC</option><option value="${BOOT.user.id}">Milik saya</option>${[...new Map([...staff.map(u=>[u.id,u.name]),...tasks.map(t=>[t.assignee,t.pic])])].filter(([id])=>id!==BOOT.user.id).map(([id,name])=>`<option value="${Number(id)}">${esc(name)}</option>`).join('')}</select>
 <select class="inp" aria-label="Prioritas"><option value="">Semua prioritas</option><option>Mendesak</option><option>Tinggi</option><option>Biasa</option></select>
 <select class="inp" aria-label="Urutan tugas" id="sort12"><option value="">Urutan awal</option><option value="due">Tenggat terdekat</option><option value="priority">Prioritas tertinggi</option></select>
 <button class="btn ghost" id="reset10">Atur ulang</button>
 <button class="btn gold" id="csv10">Unduh CSV</button></div>
 <small role="status" id="total10"></small><div class="lanes9 taskboard"></div>`;
 v.querySelector('[data-do=new]').onclick=safe9(()=>editTask9());
 const box=v.querySelector('.lanes9'),q=v.querySelector('.focus10 input'),[pic,priority]=v.querySelectorAll('.focus10 select');
 const periods=v.querySelector('#period10'),csv=v.querySelector('#csv10');
 let period='Semua',rows=[];
 const draw=()=>{
  const groups=focus10(tasks,day,{query:q.value,pic:pic.value,priority:priority.value});
  rows=[...groups[period]];
  const sort=v.querySelector('#sort12').value;
  const ranks={Mendesak:0,Tinggi:1,Biasa:2};
  if(sort)rows.sort((a,b)=>(sort==='priority'?ranks[a.priority]-ranks[b.priority]:0)||(a.due||'9999').localeCompare(b.due||'9999'));
  if(!periods.children.length) periods.innerHTML=Object.keys(groups).map(key=>`<button data-period="${key}">${key}<b></b></button>`).join('');
  for(const button of periods.children){
   button.setAttribute('aria-pressed',String(button.dataset.period===period));
   button.querySelector('b').textContent=groups[button.dataset.period].length;
  }
  csv.disabled=!rows.length;
  v.querySelector('#total10').textContent=rows.length?'Menampilkan '+rows.length+' dari '+tasks.length+' tugas · '+dt(day):'Tidak ada tugas yang cocok. Coba atur ulang filter.';
  box.innerHTML=taskStates.map(status=>{
   const list=rows.filter(t=>t.status===status);
   return `<section data-lane="${status}"><h3>${status} · ${list.length}</h3>${list.map(t=>{
    const edit=manager9()||t.assignee===BOOT.user.id;
    return `<article class="card" draggable="${edit}" data-key="${t.id}"><span class="chip ${status!=='Selesai'&&t.due<day?'red':'blue'}">${esc(t.priority)} · ${dt(t.due)}</span><h4>${esc(t.title)}</h4><p>${esc(t.pic)} · ${t.steps.filter(s=>s.done).length}/${t.steps.length} subtugas</p>${t.code?`<a href="#/admin/orders/${t.order_id}">${esc(t.code)}</a>`:''} ${edit?action9('edit','Buka tugas'):''}</article>`
   }).join('')||'<small>Belum ada tugas</small>'}</section>`
  }).join('');
  box.querySelectorAll('button').forEach(b=>b.onclick=safe9(()=>editTask9(tasks.find(t=>t.id==b.closest('article').dataset.key))));
  drag9(box,async(id,status)=>{const t=tasks.find(t=>t.id===id);if(t.status!==status){await send9('tasks',{...t,status});render()}});
 };
 periods.onclick=e=>{const b=e.target.closest('button');if(b){period=b.dataset.period;draw()}};
 v.querySelector('#reset10').onclick=()=>{period='Semua';q.value=pic.value=priority.value=v.querySelector('#sort12').value='';draw()};
 csv.onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([report10(rows)],{type:'text/csv;charset=utf-8'}));
  a.download='PIH-Tugas-'+day+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 q.oninput=pic.onchange=priority.onchange=v.querySelector('#sort12').onchange=draw;draw();
};
let month9='';
PAGES.schedule=async v=>{
 const [{tasks,day},{rows}]=await Promise.all([api('/api/tasks'),api('/api/board')]);
 v.innerHTML=head('Kalender & Gantt','Tanggal jatuh tempo pesanan dan tugas tim.',action9('new','＋ Tugas baru',true))+`<div class="line9">${action9('prev','‹ Bulan lalu')}<input class="inp" type="month" aria-label="Bulan kalender" value="${month9||day.slice(0,7)}">${action9('next','Bulan depan ›')}${action9('today','Hari ini')}</div><div class="card cal9"></div><div class="card gantt9"></div>`;
 const picker=v.querySelector('input'),cal=v.querySelector('.cal9'),gantt=v.querySelector('.gantt9');
 const events=[...rows.map(o=>({label:o.code+' · '+o.client,from:o.ordered_at?.slice(0,10),to:o.due_at?.slice(0,10),pct:o.percent,open:()=>go('orders',o.id)})),...tasks.map(t=>({label:t.title+' · '+t.pic,from:t.created.slice(0,10),to:t.due,pct:t.status==='Selesai'?100:t.steps.length?Math.round(t.steps.filter(s=>s.done).length*100/t.steps.length):0,open:()=>manager9()||t.assignee===BOOT.user.id?editTask9(t):go('tasks')}))];
 const draw=()=>{
  month9=picker.value||day.slice(0,7);picker.value=month9;
  const [y,m]=month9.split('-').map(Number),n=new Date(y,m,0).getDate(),offset=(new Date(y,m-1,1).getDay()+6)%7;
  cal.innerHTML=`<div class="days9">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(x=>'<b>'+x+'</b>').join('')}${'<div></div>'.repeat(offset)}${Array.from({length:n},(_,i)=>{
    const date=month9+'-'+String(i+1).padStart(2,'0');
    return `<div class="${day===date?'today9':''}"><button data-day="${date}" title="Tambah tugas">${i+1}</button>${events.map((o,k)=>o.to===date?`<button class="event9" data-event="${k}">${esc(o.label)}</button>`:'').join('')}</div>`
  }).join('')}</div>`;
  const bars=events.map((o,k)=>{
    if(!o.to||!o.from||o.to.slice(0,7)<month9||o.from.slice(0,7)>month9)return '';
    const start=o.from.slice(0,7)<month9?1:Number(o.from.slice(-2)),end=o.to.slice(0,7)>month9?n:Number(o.to.slice(-2));
    return `<button data-event="${k}">${esc(o.label)} · ${o.pct}%<small>${dt(o.from)} – ${dt(o.to)}</small><span><i style="margin-left:${100*(start-1)/n}%;width:${100*Math.max(1,end-start+1)/n}%;background:linear-gradient(90deg,#3155dc ${o.pct}%,#b6c8ff ${o.pct}%)"></i></span></button>`
  }).join('');
  gantt.innerHTML='<h3>Durasi dan progres</h3><p class="sub">Dari tanggal masuk hingga tenggat. Biru tua menunjukkan bagian yang selesai.</p>'+(bars||'Tidak ada rentang kerja di bulan ini.');
  v.querySelectorAll('[data-event]').forEach(b=>b.onclick=safe9(events[b.dataset.event].open));
  v.querySelectorAll('[data-day]').forEach(b=>b.onclick=safe9(()=>editTask9({},b.dataset.day)));
 };
 v.querySelectorAll('[data-do]').forEach(b=>b.onclick=safe9(()=>{
  const key=b.dataset.do;if(key==='new')return editTask9();
  const [y,m]=month9.split('-').map(Number);picker.value=key==='today'?day.slice(0,7):new Date(Date.UTC(y,m+(key==='prev'?-2:0),1)).toISOString().slice(0,7);draw()
 }));
 picker.onchange=draw;draw();
};
function deskContacts(rows,kind,services){
 const leads=kind==='leads',inv=kind==='inv',partner=kind==='pt';
 const tableHost=$('#t'),section=document.createElement('div');
 tableHost.before(section);
 const key='pih9-'+kind;
 section.innerHTML=`<div class="line9">${action9('table','Tabel') }${action9('cards',leads?'Pipeline':'Kartu')}<input type="search" aria-label="Cari kartu" placeholder="Cari nama atau kode…" class="inp"></div><div class="${leads?'lanes9':'contact9-card-view'}"></div>`;
 const cards=section.lastElementChild,query=section.querySelector('input');
 const display=mode=>{
  const grid=mode==='cards';
  tableHost.hidden=grid;cards.hidden=query.hidden=!grid;
  section.querySelectorAll('[data-do]').forEach(b=>{b.className='btn sm '+(mode===b.dataset.do?'gold':'ghost')});
 };
 section.querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>{localStorage.setItem(key,b.dataset.do);display(b.dataset.do)});
 display(localStorage.getItem(key)||'table');
 const leadMove=async(id,status)=>{
   const row=rows.find(r=>r.id===id);
   if(!row||row.status===status||!LEAD_STATUS.includes(status))return;
   if(status==='closing'&&!confirm('Tandai closing? Konversi menjadi klien tetap dilakukan terpisah melalui tabel.')){draw();return}
   try{await api('/api/leads/'+id,{method:'PUT',body:{status}});render()}catch(e){draw();throw e}
 };
 const draw=()=>{
  const list=rows.filter(r=>[r.code,r.name,r.email,r.client,r.partner,r.phone,r.order_code].join(' ').toLowerCase().includes(query.value.toLowerCase()));
  const card=r=>{
   const name=inv?(r.audience==='mitra'?r.partner:r.client):r.name;
   return `<article class="card card-border contact9-card" draggable="${leads}" data-key="${r.id}">
    <div class="line9"><span class="avatar">${esc(initials(name||'?'))}</span><small>${esc(r.code||r.source||'')}</small></div>
    <h3 class="user-name">${esc(name)}</h3>
    ${inv?`<h2>${money(r.total)}</h2><p>${chip(r.status)} · ${dt(r.due_at)}</p>`:`<p class="user-contact">${esc(r.phone||'—')}<br>${r.email&&/^[^\s@?]+@[^\s@?]+$/.test(r.email)?`<a class="user-email" href="mailto:${encodeURIComponent(r.email)}">${esc(r.email)}</a>`:esc(r.email||'')}</p>`}
    ${leads?`<select class="inp" aria-label="Tahap prospek">${LEAD_STATUS.map(s=>option9(s,s.replaceAll('_',' '),r.status)).join('')}</select>`:''}
    <div class="line9 card-footer">${action9('detail',leads?'Edit':'Detail',true)}${leads||kind==='clients'?action9('notes','Catatan'):''}${leads?action9('follow','Tindak lanjut'):''}</div></article>`
  };
  cards.innerHTML=leads?LEAD_STATUS.map(s=>{
   const group=list.filter(r=>r.status===s);
   return `<section data-lane="${s}"><h3>${chip(s)} · ${group.length}</h3>${group.map(card).join('')}</section>`
  }).join(''):list.map(card).join('')||'<p>Tidak ada hasil.</p>';
  if(leads)drag9(cards,leadMove);
  cards.querySelectorAll('[data-key]').forEach(el=>{
   const row=rows.find(r=>r.id==el.dataset.key);
   if(leads)el.querySelector('select').onchange=safe9(e=>leadMove(row.id,e.target.value));
   el.querySelectorAll('button').forEach(b=>b.onclick=safe9(()=>{
    if(b.dataset.do==='notes')return openNotes(leads?'lead':'client',row.id,row.name);
    if(b.dataset.do==='follow')return editTask9({lead_id:row.id,title:'Hubungi '+row.name});
    return leads?leadForm(row,services):partner?partnerDetail(row):inv?invoiceDetail(row):clientDetail(row)
   }));
  });
 };
 query.oninput=draw;draw();
}
function folderDisplay(host,rows){
 const tools=document.createElement('div');tools.className='line9';
 tools.innerHTML=action9('grid','Kisi')+action9('list','Daftar')+action9('expand','Buka semua');
 host.prepend(tools);
 if(rows.length){
   const button=document.createElement('button');button.className='btn ghost sm';button.textContent='Galeri dokumen';tools.append(button);
   button.onclick=()=>{
    let index=0;
    const files=rows.filter(r=>Number.isInteger(Number(r.id)));
    const open=()=>{
      const item=files[index];
      drawer(item.title,`<div class="line9">${action9('back','‹')} <b>${index+1} / ${files.length}</b> ${action9('forward','›')}</div>
      <p>${esc(item.order_code||item.client||'')} · ${esc(item.category)}</p>
      <iframe title="Pratinjau berkas" style="border:0;width:100%;height:50vh" src="/api/documents/${item.id}/preview"></iframe>`,
      `<a class="btn ghost sm" target="_blank" rel="noopener" href="/api/documents/${item.id}/preview">Buka berkas</a><a class="btn gold sm" href="/api/documents/${item.id}/download">Unduh</a>`);
      $('#drawerBody [data-do=back]').onclick=()=>{index=(index+files.length-1)%files.length;open()};
      $('#drawerBody [data-do=forward]').onclick=()=>{index=(index+1)%files.length;open()};
    };open();
   };
 }
 host.querySelectorAll('.doc').forEach(d=>d.classList.add('file-compact-card'));
 const show=list=>{
  host.classList.toggle('fileList9',list);
  tools.querySelectorAll('button').forEach((b,i)=>{if(i!==2)b.className='btn sm '+(Number(list)===i?'gold':'ghost')});
 };
 show(false);
 tools.onclick=e=>{
  if(!e.target.dataset.do)return;
  if(e.target.dataset.do==='expand'){
    const all=[...host.querySelectorAll('details:not([hidden])')],open=all.some(x=>!x.open);
    all.forEach(x=>x.open=open);e.target.textContent=open?'Tutup semua':'Buka semua';
  }else show(e.target.dataset.do==='list');
 };
}
function enhancePIH(v){
 const p=ROUTE.page;
 if(['c-home','m-home'].includes(p)){
  const panel=document.createElement('div');panel.className='tiles9 portal9';
  panel.innerHTML=BOOT.menus.filter(m=>!m.endsWith('home')&&!m.endsWith('account')).map(m=>`<button data-page="${m}"><i class="las la-${navIcons[m.slice(2)]||'columns'}"></i>${esc(MENU[m][1])}</button>`).join('');
  panel.insertAdjacentHTML('beforeend','<button id="help9"><i class="las la-comments"></i>Panduan portal</button>');
  v.querySelector('.page-head')?.after(panel);
  panel.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));
  $('#help9').onclick=()=>guide9(p.slice(0,2));
 }
 if(p==='orders'&&ROUTE.id&&allowed9('tasks')&&v.querySelector('.acts')){
  const acts=v.querySelector('.acts');
  acts.insertAdjacentHTML('beforeend',action9('addTask','＋ Tugas'));
  acts.lastElementChild.onclick=safe9(()=>editTask9({order_id:Number(ROUTE.id),title:'Tindak lanjut '+(v.querySelector('h1')?.textContent||'pesanan')}));
 }

}
document.addEventListener('dragover',e=>{
 if(e.target.matches('input[type=file]')){e.preventDefault();e.target.classList.add('drop9')}
});
document.addEventListener('dragleave',e=>e.target.classList?.remove('drop9'));
document.addEventListener('drop',e=>{
 const input=e.target.closest('input[type=file]');if(!input)return;
 e.preventDefault();input.classList.remove('drop9');
 if(!input.multiple&&e.dataTransfer.files.length>1){warn('Pilih satu berkas.');return}
 input.files=e.dataTransfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
});
function recovery9(user){
 const host=drawer('Pemulihan · '+user.name,`<p>Pastikan identitas pengguna sudah diverifikasi. Kode baru membatalkan kode sebelumnya.</p><form><label>Kata sandi pemilik<input required class="inp" type="password" autocomplete="current-password"></label><button class="btn gold sm">Buat kode sekali pakai</button></form>`);
 host.querySelector('form').onsubmit=safe9(async e=>{
  e.preventDefault();
  const {token}=await send9('auth/issue',{id:user.id,current:host.querySelector('input').value});
  host.innerHTML=`<p>Sampaikan secara privat kepada pengguna terverifikasi. Berlaku 15 menit.</p><input readonly aria-label="Kode sekali pakai" class="inp" value="${esc(token)}">`;
  host.querySelector('input').select();
 });
}
function guide9(prefix){
 const faq=[
 ['Bagaimana mengecek progres?','Buka nomor pesanan untuk melihat tahap yang tersedia dan status terbaru.','orders'],
 ['Di mana mengirim persyaratan?','Pilih pesanan terkait, lalu gunakan tombol unggah persyaratan. Periksa kembali judul dan berkas sebelum mengirim.','orders'],
 ['Bagaimana mengunduh hasil?','Buka folder pesanan. Dokumen tersedia setelah tim merilisnya untuk akun Anda.','documents'],
 ['Kapan pembayaran jatuh tempo?','Periksa tanggal dan sisa pembayaran tiap termin pada tagihan.','billing'],
 ['Masih perlu bantuan?','Kirim pertanyaan melalui tiket bantuan. Cantumkan nomor pesanan dan hindari mencantumkan kata sandi.','help']
 ];
 const root=drawer('Panduan portal','<p class="sub">Pilih pertanyaan untuk melihat langkah berikutnya.</p><div class="guide9"></div><div class="answer9" aria-live="polite"></div>');
 const list=root.querySelector('.guide9'),answer=root.querySelector('.answer9');
 list.innerHTML=faq.map(([q],i)=>action9(i,q)).join('');
 list.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  const [q,a,m]=faq[b.dataset.do],dest=prefix+m;
  answer.innerHTML=`<p><b>${esc(q)}</b></p><p>${esc(a)}</p>${action9('go',MENU[dest][1],true)}`;
  answer.querySelector('button').onclick=()=>{closeDrawer();go(dest)};
 });
}
