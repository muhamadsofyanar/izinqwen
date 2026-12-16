'use strict';
const postPIH=(url,body)=>api(url,{method:'POST',body});
async function integrations(host){
  const data=await api('/api/integrations'),owner=BOOT.user.role==='owner';
  const labels={mailketing:'Email · Mailketing',starsender:'WhatsApp · StarSender',doit:'Pembayaran · Doit.id'};
  host.innerHTML=`<h2>Integrasi</h2><p class="sub">Email dan WhatsApp meneruskan judul notifikasi portal ke kontak akun aktif. Pengiriman uji memakai layanan nyata. Hanya owner dapat mengubah konfigurasi.</p>
  <div style="display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));margin-bottom:18px">
  ${data.channels.map(c=>{
    const pay=c.name==='doit';
    return `<section class="card" style="min-width:0;overflow-wrap:anywhere"><h3>${labels[c.name]}</h3>
      <p class="sub">${c.enabled?'Aktif':'Nonaktif'} · ${c.stored?'Kunci tersimpan':'Belum ada kunci'} ${pay?' · '+c.mode:''}</p>
      ${owner?`<form class="form" data-channel="${c.name}" autocomplete="off">
      ${pay?`<label>Lingkungan<select name="mode" class="inp"><option value="test">Sandbox</option><option value="live" ${c.mode==='live'?'selected':''}>Live · uang nyata</option></select></label>`:''}
      ${c.name==='mailketing'?`<label>Nama pengirim<input class="inp" name="sender" value="${esc(c.sender||BOOT.settings.brand)}"></label><label>Email terverifikasi<input type="email" class="inp" name="email" value="${esc(c.email||'')}"></label>`:''}
      <label>${c.name==='starsender'?'Device API key':pay?'API key':'API token'}<input autocomplete="new-password" class="inp" type="password" name="token" placeholder="${c.stored?'Kosongkan untuk mempertahankan':'Masukkan kunci'}"></label>
      ${pay?`<label>Signing secret<input class="inp" name="secret" type="password" autocomplete="new-password" placeholder="${c.signed?'Tersimpan':'Rahasia webhook'}"></label><small>URL webhook untuk portal Doit<br><code>${esc(location.origin)}/api/doit/webhook</code><br>Gunakan domain HTTPS publik. Sandbox tidak membukukan pembayaran.</small>`:''}
      <p><label><input type="checkbox" name="enabled" ${c.enabled?'checked':''}> Aktifkan ${pay?'checkout':'notifikasi otomatis'}</label></p>
      <button class="btn gold sm">Simpan ${labels[c.name].split(' · ')[1]}</button>
      ${pay?'':'<button class="btn ghost sm" type="button" data-test>Kirim uji</button>'}</form>`:''}</section>`;
  }).join('')}</div>
  <details class="card" style="margin-bottom:20px"><summary style="cursor:pointer">Riwayat pengiriman dan pembayaran Doit</summary>
  ${[...data.history,...data.bills].map(x=>`<p style="overflow-wrap:anywhere">${dtt(x.at)} · ${esc(x.channel||x.mode+' '+x.ref+' '+money(x.amount))} · <b>${esc(x.state)}</b></p>`).join('')||'<p>Belum ada aktivitas.</p>'}</details>`;
  host.querySelectorAll('form').forEach(f=>{
    const name=f.dataset.channel,url='/api/integrations/'+name;
    f.onsubmit=async e=>{
      e.preventDefault();const body=Object.fromEntries(new FormData(f));body.enabled=body.enabled==='on';
      if(body.enabled && !confirm(body.mode==='live'?'Aktifkan pembayaran uang nyata?':body.mode?'Aktifkan sandbox Doit?':'Teruskan notifikasi baru secara otomatis ke kontak akun aktif?'))return;
      try{await postPIH(url,body);ok('Konfigurasi disimpan');await integrations(host);}catch(e){err(e);}
    };
    const test=f.querySelector('[data-test]');
    if(test)test.onclick=async()=>{
      const target=prompt('Kirim pesan nyata dengan konfigurasi tersimpan. Masukkan '+(name==='mailketing'?'email':'nomor WhatsApp')+' tujuan uji.');
      if(!target)return;
      test.disabled=true;
      try{await postPIH(url+'/test',{target});ok('Permintaan diterima penyedia');}catch(e){err(e);}finally{test.disabled=false;}
    };
  });
}
function payButtons(v){
  v.querySelectorAll('[data-pay]').forEach(b=>b.onclick=async()=>{
    b.disabled=true;
    try{const d=await postPIH('/api/checkout/'+b.dataset.pay,{});location.assign(d.url);}catch(e){err(e);b.disabled=false;}
  });
}
PAGES.board=async v=>{
  const {rows,day,staff}=await api('/api/board');
  let automatic=false; const stages11=['Pesanan baru','Verifikasi','Diproses','Pemeriksaan','Siap diserahkan','Selesai'];
  const manage=['owner','admin'].includes(BOOT.user.role);
  v.innerHTML=head('Papan kerja','Seret kartu ke kolom hijau atau pilih Pindahkan. Di ponsel, tahan pegangan Seret.')+
    `${work12.panel(staff,BOOT.user,states11)}
    ${manage?`<details class="card" style="margin-bottom:14px"><summary style="cursor:pointer">Beban kerja dan penyelesaian per PIC</summary><div class="mini">${staff.map(person=>{const jobs=rows.filter(o=>o.pic_id===person.id);return `<div class="m"><b>${esc(person.name)}</b><small>${jobs.length} pesanan · ${jobs.filter(o=>o.lane===5).length} selesai · ${jobs.filter(o=>o.lane!==5&&o.due_at&&o.due_at<day).length} terlambat</small></div>`;}).join('')}</div></details>`:''}
    <div class="line9"><button class="btn gold sm" id="mode11">Tahapan otomatis</button><button class="btn ghost sm" id="task11">Tugas tim</button><button class="btn ghost sm" id="cal11">Kalender & Gantt</button></div><p id="hint11" class="sub"></p><div id="lanes"  style="display:grid;grid-template-columns:repeat(6,255px);overflow:auto;gap:12px;padding-bottom:20px;align-items:start"></div>`;
  $('#task11').onclick=()=>go('tasks');
  $('#cal11').onclick=()=>go('schedule');
  $('#mode11').onclick=()=>{automatic=!automatic;paint();$('#lanes').scrollLeft=0};
  const paint=()=>{
    const labels=automatic?stages11:Object.values(states11);
    $('#mode11').textContent=automatic?'Kembali ke status proyek':'Tahapan otomatis';
    $('#hint11').textContent=automatic?'Tahapan mengikuti progres dan dokumen. Buka pesanan untuk memperbaruinya.':BOOT.user.role==='docs'?'Status proyek · akses baca saja':'Status proyek · Riwayat tersedia di detail pesanan.';
    $('#lanes').style.gridTemplateColumns='repeat('+labels.length+',265px)';
    const groups=work12.groups(rows,day,$('#boardQuery').value,$('#person12').value,$('#status12').value);
    const selected=groups[scope];
    const late=o=>o.due_at && o.due_at<day && o.lane!==5;
    v.querySelectorAll('[data-scope12]').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset.scope12===scope));
      b.querySelector('b').textContent=groups[b.dataset.scope12].length;
    });
    $('#count12').textContent=selected.length+' dari '+rows.length+' pesanan · '+day;
    $('#export12').disabled=!selected.length;
    $('#export12').onclick=()=>work12.save(work12.csv(selected,states11),'PIH-Pesanan-'+day+'.csv');
    $('#list12').textContent=list?'Tampilkan papan':'Daftar tenggat';
    $('#mode11').hidden=list;
    if(list)$('#hint11').textContent='Pesanan aktif diurutkan dari tenggat terdekat. Pesanan selesai ada di akhir.';
    if(list||!selected.length)$('#lanes').style.gridTemplateColumns='minmax(0,1fr)';
    if(!selected.length)$('#lanes').innerHTML='<p class="card">Tidak ada pesanan yang cocok. Coba atur ulang filter.</p>';
    else if(list)$('#lanes').innerHTML=work12.list(selected,day,states11,manage);
    else     $('#lanes').innerHTML=labels.map((label,i)=>{
      const dest=Object.keys(states11)[i];const group=selected.filter(o=>automatic?o.lane===i:o.status===dest);
      return `<section ${automatic?'':'data-dest="'+dest+'"'}><h3>${label} <span class="chip gray">${group.length}</span></h3>${group.map(o=>`<article data-order="${o.id}" class="card" style="margin:10px 0;overflow-wrap:anywhere">${automatic?'':controls11(o)}<a href="#/admin/orders/${o.id}"><strong>${esc(o.client)}</strong><br>${esc(o.code)}</a>
      <p>${esc(o.services||'')}</p>${progress(o.percent)}<small>${esc(o.step||'')} · ${o.percent}%</small>
      <p>${esc(o.pic||'Tanpa PIC')}<br><span class="chip ${late(o)?'red':'gray'}">${late(o)?'Terlambat · ':''}${o.due_at?dt(o.due_at):'Tanpa tenggat'}</span></p>
      ${o.status==='on_hold'?chip(o.status):''}
      ${o.review?`<p>${o.review} berkas perlu diperiksa</p>`:''}
      ${o.missing.length?`<p>Belum tersedia · ${esc(o.missing.join(', '))}</p>`:''}
      <a class="btn ghost sm" href="#/admin/orders/${o.id}">Buka</a> ${manage?`<button class="btn gold sm" data-assign="${o.id}">Atur PIC</button>`:''}</article>`).join('')||'<p class="sub">Tidak ada pesanan</p>'}</section>`;
    }).join('');
    if(!automatic&&!list&&selected.length)connect11($('#lanes'),rows,paint);
    v.querySelectorAll('[data-assign]').forEach(b=>b.onclick=()=>{
      const o=rows.find(o=>o.id==b.dataset.assign);
      formDrawer('Penugasan '+esc(o.code),[{name:'pic',label:'Penanggung jawab',type:'select',required:true,options:staff.map(s=>({v:s.id,l:s.name}))},{name:'due',label:'Tenggat pesanan',type:'date',required:true}],{pic:o.pic_id,due:o.due_at},async body=>{await postPIH('/api/board/'+o.id,body);render();});
    });
  };
  let scope='all',list=false;
  v.querySelectorAll('[data-scope12]').forEach(b=>b.onclick=()=>{scope=b.dataset.scope12;paint()});
  $('#clear12').onclick=()=>{scope='all';$('#boardQuery').value=$('#person12').value=$('#status12').value='';paint()};
  $('#list12').onclick=()=>{list=!list;paint()};
  $('#boardQuery').oninput=$('#person12').onchange=$('#status12').onchange=paint;paint();
};
const outputsPIH=['AKTA','SK','NPWP','NIB','PERUBAHAN','LAINNYA'];
function workDocs(host,d){
  const o=d.order,manager=['owner','admin'].includes(BOOT.user.role);
  const missing=d.required.filter(cat=>!d.documents.some(x=>x.category===cat));
  const section=document.createElement('section');
  section.className='card';section.style.marginBottom='16px';
  section.innerHTML=`<h3>Hasil layanan · ${d.required.length? (d.required.length-missing.length)+' / '+d.required.length:'Belum ditentukan'}</h3>
    <p class="sub">Kelengkapan dihitung dari berkas yang masuk. Periksa status rilis secara terpisah.</p>
    ${outputsPIH.map(cat=>`<label style="display:inline-block;margin:6px"><input type="checkbox" value="${cat}" ${manager?'':'disabled'} ${d.required.includes(cat)?'checked':''}> ${cat}</label>`).join('')}
    ${manager?'<button class="btn ghost sm" id="saveOutputs">Simpan target</button>':''}
    <p>${missing.length?'Belum tersedia · '+esc(missing.join(', ')):d.required.length?'Seluruh hasil tersedia.':''}</p>
    <button class="btn gold sm" id="batchUp">Unggah beberapa berkas</button>
    ${d.documents.length?`<a class="btn ghost sm" href="/api/folders/${o.id}/zip">Unduh ZIP</a>`:''}
    ${(manager||BOOT.user.role==='docs')&&d.documents.length?'<button class="btn ghost sm" id="bulkRelease">Rilis pilihan</button>':''}`;
  host.prepend(section);
  const refresh=async()=>{await render();document.querySelector('[data-t="docs"]')?.click();};
  if(manager)$('#saveOutputs').onclick=async()=>{
    try{await postPIH('/api/outputs/'+o.id,{cats:[...section.querySelectorAll(':checked')].map(el=>el.value)});await refresh();}catch(e){err(e);}
  };
  $('#batchUp').onclick=()=>uploadMany(o,refresh,false);
  if($('#bulkRelease'))$('#bulkRelease').onclick=()=>{
    const docs=d.documents.filter(x=>outputsPIH.includes(x.category));
    drawer('Rilis hasil layanan',`<p>Pilih berkas dan penerima. Berkas persyaratan dikecualikan.</p><select id="aud" class="inp"><option value="klien">Klien</option>${o.partner_id?'<option value="mitra">Mitra</option>':''}</select>
    ${docs.map(x=>`<p><label><input type="checkbox" data-release="${x.id}"> ${esc(x.title)} · v${x.version}</label></p>`).join('')||'<p>Belum ada hasil layanan.</p>'}`, '<button class="btn gold" id="releaseNow">Rilis pilihan</button>');
    $('#releaseNow').onclick=async e=>{
      const ids=[...document.querySelectorAll('[data-release]:checked')],audience=$('#aud').value;
      if(!ids.length||!confirm('Rilis '+ids.length+' dokumen ke '+audience+'?'))return;
      e.target.disabled=true;let count=0;
      try{for(const el of ids){await postPIH('/api/documents/'+el.dataset.release+'/release',{audience,version:docs.find(x=>x.id==el.dataset.release).version});count++;}ok(count+' dokumen dirilis');}
      catch(e){err(new Error(count+' berhasil. '+e.message));}
      closeDrawer();await refresh();
    };
  };
}
function uploadMany(o,refresh,portal){
  drawer(portal?'Kirim persyaratan':'Unggah ke '+esc(o.code),`<p>PDF, JPG atau PNG · maksimal 15 MB per berkas. ${portal?'Tim akan memeriksa dokumen Anda.':'Periksa kategori setiap berkas sebelum mengirim.'}</p><input id="manyFiles" type="file" multiple accept=".pdf,.jpg,.jpeg,.png"><div id="fileList"></div>`,'<button class="btn gold" id="uploadNow">Kirim berkas</button>');
  const input=$('#manyFiles'),button=$('#uploadNow');
  input.onchange=()=>$('#fileList').innerHTML=[...input.files].map(f=>`<p>${esc(f.name)}${portal?'':`<select class="inp">${DOC_CATS.map(c=>`<option ${c==='PERSYARATAN'?'selected':''}>${c}</option>`).join('')}</select>`}</p>`).join('');
  button.onclick=async()=>{
    const files=[...input.files],cats=[...$('#fileList').querySelectorAll('select')].map(s=>s.value);
    if(!files.length)return;
    button.disabled=true;let count=0;
    try{
      for(const f of files){
        const body=new FormData();body.append('file',f);
        if(!portal){body.append('category',cats[count]);body.append('title',f.name);body.append('order_id',o.id);}
        await postPIH(portal?'/api/requirements/'+o.id:'/api/documents',body);count++;
      }ok(count+' berkas terkirim');
    }catch(e){err(new Error(count+' berhasil. Terhenti pada '+files[count]?.name+'. '+e.message));}
    closeDrawer();await refresh();
  };
}
