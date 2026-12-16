'use strict';
const { $, esc, money, short, dt, dtt, api, ok, err, warn, drawer, closeDrawer, formDrawer, readForm, validForm, table, chip, bars, donut, spark, progress, initials } = U;
let BOOT = null, ROUTE = { page: '', id: null }, CACHE = {};

const MENU = { impor:["⇧","Impor Excel","Operasional"], board: ["▥","Papan kerja","Operasional"], website: ['▦','Website','Kendali'],
  dashboard: ['◈', 'Ringkasan', 'Operasional'], leads: ['◉', 'CRM / Lead', 'Operasional'], clients: ['◎', 'Klien & Badan Hukum', 'Operasional'],
  orders: ['▤', 'Pesanan', 'Operasional'], documents: ['▣', 'Dokumen', 'Operasional'], tickets: ['✉', 'Bantuan', 'Operasional'],
  invoices: ['▦', 'Invoice', 'Keuangan'], payments: ['◍', 'Pembayaran', 'Keuangan'], finance: ['◐', 'Biaya & Jurnal', 'Keuangan'], reports: ['◑', 'Laporan', 'Keuangan'],
  partners: ['◈', 'Mitra', 'Jaringan'], vendors: ['◒', 'Vendor & Notaris', 'Jaringan'], services: ['◓', 'Layanan & Harga', 'Jaringan'],
  users: ['◔', 'Pengguna', 'Kendali'], audit: ['◕', 'Audit', 'Kendali'], settings: ['⚙', 'Pengaturan', 'Kendali'],
  'c-home': ['◈', 'Ringkasan', 'Portal Klien'], 'c-orders': ['▤', 'Pesanan Saya', 'Portal Klien'], 'c-documents': ['▣', 'Dokumen', 'Portal Klien'],
  'c-billing': ['▦', 'Tagihan', 'Portal Klien'], 'c-help': ['✉', 'Bantuan', 'Portal Klien'],
  'm-home': ['◈', 'Ringkasan', 'Portal Mitra'], 'm-catalog': ['◓', 'Katalog Harga', 'Portal Mitra'], 'm-submit': ['＋', 'Ajukan Pesanan', 'Portal Mitra'],
  'm-orders': ['▤', 'Pesanan', 'Portal Mitra'], 'm-documents': ['▣','Dokumen','Portal Mitra'], 'm-billing': ['▦', 'Tagihan', 'Portal Mitra'], 'm-help': ['✉', 'Bantuan', 'Portal Mitra']
};
const ROLE_LABEL = { owner: 'Owner / Pemilik', admin: 'Administrator', ops: 'Staf Operasional', docs: 'Staf Dokumen', finance: 'Staf Keuangan', mitra: 'Mitra', klien: 'Klien' };

function go(page, id) { location.hash = `#/${BOOT.user.role === 'klien' ? 'klien' : BOOT.user.role === 'mitra' ? 'mitra' : 'admin'}/${page.replace(/^[cm]-/, '')}${id ? '/' + id : ''}`; }
function parseHash() {
  if(BOOT.user.role==='owner'&&!BOOT.menus.includes('impor'))BOOT.menus.splice(1,0,'impor');
  const h = location.hash.replace(/^#\/?/, '').split('/');
  const area = h[0] || 'admin'; let page = h[1] || '';
  const pre = area === 'klien' ? 'c-' : area === 'mitra' ? 'm-' : '';
  if (area === 'klien') page = page === 'home' ? 'c-home' : 'c-' + page;
  else if (area === 'mitra') page = page === 'home' ? 'm-home' : 'm-' + page;
  if (!MENU[page] || !BOOT.menus.includes(page)) page = BOOT.menus[0];
  return { page, id: h[2] || null };
}
const navIcons = {impor:'file-excel','board': 'columns', 'website': 'globe', 'dashboard': 'th-large', 'leads': 'bullseye', 'clients': 'building', 'orders': 'briefcase', 'documents': 'folder-open', 'tickets': 'comments', 'invoices': 'file-invoice', 'payments': 'credit-card', 'finance': 'wallet', 'reports': 'chart-bar', 'partners': 'handshake', 'vendors': 'balance-scale', 'services': 'tags', 'users': 'users', 'audit': 'history', 'settings': 'cog', 'home': 'th-large', 'billing': 'file-invoice', 'help': 'comments', 'catalog': 'tags', 'submit': 'plus-circle'};
const fold = $('#fold');
function setCompact(on) {
  $('#shell').classList.toggle('compact',on);
  fold.setAttribute('aria-expanded', String(!on));
  fold.setAttribute('aria-label', on?'Perluas menu':'Ciutkan menu');
}
if (window.localStorage) setCompact(localStorage.getItem('pih.compact')==='1');
fold.onclick=()=>{
  const on=!$('#shell').classList.contains('compact');
  setCompact(on);
  localStorage.setItem('pih.compact',on?'1':'0');
};
function nav() {
  const groups = {};
  BOOT.menus.forEach(m => { const g = MENU[m][2]; (groups[g] = groups[g] || []).push(m); });
  $('#sideNav').innerHTML = Object.entries(groups).map(([g, items]) =>
    `<section class="menu-group"><div class="grp nav-header">${g}</div><div class="navbar-nav">` + items.map(m =>
      `<div class="nav-item"><a href="#" title="${MENU[m][1]}" aria-label="${MENU[m][1]}" data-page="${m}" class="nav-link ${ROUTE.page===m?'on':''}" ${ROUTE.page===m?'aria-current="page"':''}><span aria-hidden="true" class="nav-icon-wrap las la-${navIcons[m.replace(/^[cm]-/,'')]||'columns'}"></span><span class="nav-link-text">${MENU[m][1]}</span></a></div>`).join('')+'</div></section>').join('');
  const extra={forms:'Formulir',account:'Keamanan',authenticator:'Authenticator'};
  if(BOOT.user.role==='owner')Object.assign(extra,{layout:'Desain website',pages:'Halaman & media',copy:'Teks beranda',builder:'Editor formulir',letters:'Template surat',crm:'Penawaran',promo:'Voucher',pricing:'Harga mitra',partner:'Pencairan',business:'Komisi',calendar:'Kalender',metrics:'Analitik',outbox:'Pesan & transaksi',files:'Pertukaran data',permissions:'Hak akses',config:'Pengaturan V16',features:'Otomatisasi',system:'Sistem'});
  if(BOOT.user.role==='mitra')Object.assign(extra,{partner:'Saldo mitra',business:'Referral'});
  $('#sideNav').insertAdjacentHTML('beforeend','<section class="menu-group"><div class="grp nav-header">Pusat layanan</div><div class="navbar-nav">'+Object.entries(extra).map(([id,t])=>'<div class="nav-item"><a class="nav-link '+(location.hash==='#/studio/'+id?'on':'')+'" href="#/studio/'+id+'"><span class="nav-icon-wrap las la-columns"></span><span class="nav-link-text">'+t+'</span></a></div>').join('')+'</div></section>');
  $('#sideNav').onclick = e => { const a = e.target.closest('[data-page]'); if (!a) return; e.preventDefault(); go(a.dataset.page); $('#side').classList.remove('open'); };
}
function head(title, sub, acts) {
  return `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;
}
function blockerBanner() {
  const pend = Object.entries(BOOT.blockers).filter(([, b]) => !b.approved);
  if (!pend.length || !['owner', 'admin'].includes(BOOT.user.role)) return '';
  return `<div class="banner"><span>⚠</span><div><b>${pend.length} keputusan Owner belum disetujui</b>Transaksi terkait dinonaktifkan dengan konfigurasi aman: ${pend.map(([id, b]) => id).join(', ')}. <a href="#" data-page="settings" style="color:var(--gold);text-decoration:underline">Tinjau di Pengaturan</a>.</div></div>`;
}
async function render() {
  ROUTE = parseHash(); nav(); $('#side').classList.remove('open');
  if(/^#\/studio\/[a-z]+$/.test(location.hash)){
    $('#crumb').textContent='Pusat layanan · V16';
    $('#view').innerHTML='<iframe title="Pusat layanan" style="border:0;width:100%;height:calc(100dvh - 115px)" src="/pusat?embed=1#'+location.hash.split('/')[2]+'"></iframe>';return;
  }
  $('#crumb').innerHTML = `${MENU[ROUTE.page][1]} <small>· ${ROLE_LABEL[BOOT.user.role]}</small>`;
  const v = $('#view'); v.innerHTML = '<div class="empty">Memuat…</div>';
  try { await PAGES[ROUTE.page](v, ROUTE.id); } catch (e) { v.innerHTML = `<div class="empty"><b>Gagal memuat</b>${esc(e.message)}</div>`; }
  v.querySelectorAll('[data-page]').forEach(a => a.onclick = ev => { ev.preventDefault(); go(a.dataset.page); });
  if(typeof enhancePIH==='function') enhancePIH(v);
  decoratePortal(v); v.scrollTop = 0; window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============ ADMIN PAGES ============ */
const PAGES = {};

PAGES.dashboard = async v => {
  const d = await api('/api/dashboard');
  const k = d.kpi;
  const tasks = {verify:'payments',hold:'orders',qa:'documents',overdue:'invoices',leads:'leads'};
  const accessible = Object.keys(tasks).filter(key=>BOOT.menus.includes(tasks[key]));
  const count = accessible.reduce((n,key)=>n+d.queue[key],0);
  const metricIcons=['coins','money-bill-wave','chart-line','wallet','arrow-down','arrow-up','receipt','calculator'];
  const kpi = (cls, label, val, sub) => `<div class="kpi ${cls}"><i aria-hidden="true" class="las la-${metricIcons.shift()}"></i><small>${label}</small><b>${val}</b><span>${sub || ''}</span></div>`;
  v.innerHTML = blockerBanner() + head('Ringkasan Operasional', 'Ringkasan keuangan dan pekerjaan yang masih terbuka.',
    `<button class="btn ghost sm" id="refresh">↻ Segarkan</button><button class="btn gold sm" id="newOrder">＋ Pesanan Baru</button>`) +
    `<div class="kpis">
      ${kpi('gold', 'Omzet pesanan', money(k.omzet), `${k.orders} pesanan tercatat`)}
      ${kpi('green', 'Uang diterima', money(k.paid), 'terverifikasi')}
      ${kpi('blue', 'Pendapatan diakui', money(k.revenue), 'basis akrual')}
      ${kpi('violet', 'Laba bersih', money(k.profit), `margin kotor ${k.margin}%`)}
      ${kpi('red', 'Piutang', money(k.ar), 'belum tertagih')}
      ${kpi('teal', 'Utang', money(k.ap), 'kepada vendor')}
      ${kpi('', 'Posisi kas', money(k.cash), 'kas masuk − keluar')}
      ${kpi('', 'Total biaya', money(k.expense), 'HPP + operasional')}
    </div>
    <div class="grid2">
      <div class="card"><h3>Antrean tindakan<span class="pill">${count} item</span></h3><div class="sub">${count?'Pilih tugas untuk membuka modul terkait.':'Tidak ada tugas yang menunggu.'}</div>
        <div class="queue">
          ${[['verify', 'Pembayaran menunggu verifikasi', 'Keuangan', 'red', 'payments'], ['hold', 'Pesanan tertunda', 'Operasional', 'amber', 'orders'], ['qa', 'Dokumen menunggu pemeriksaan', 'Dokumen', 'violet', 'documents'], ['overdue', 'Termin jatuh tempo', 'Penagihan', 'blue', 'invoices'], ['leads', 'Lead belum ditindaklanjuti', 'CRM', 'teal', 'leads']]
      .filter(([key])=>accessible.includes(key) && d.queue[key]>0).sort(([a],[b])=>d.queue[b]-d.queue[a]).map(([key, label, sub, cls, page]) => `<div class="q" data-go="${page}"><div class="n chip ${cls}" style="width:38px;height:38px;border-radius:11px">${d.queue[key]}</div><div><b>${label}</b><small>${sub}</small></div><span class="arrow">→</span></div>`).join('')}
        </div>
      </div>
      <div class="card"><h3>Layanan terlaris</h3><div class="sub">Nilai pesanan per layanan</div>${donut(d.byService.map(s => ({ l: s.name.replace('Pendirian ', ''), v: s.v })))}</div>
    </div>
    <div class="grid2">
      <div class="card"><h3>Arus kas bulanan</h3><div class="sub">Kas bersih per periode pencatatan</div>${d.monthly.length ? cashView(d.monthly) : '<div class="empty">Belum ada jurnal.</div>'}
        <div class="legend"><span>Kiri · kas berkurang &nbsp; / &nbsp; Kanan · kas bertambah</span></div></div>
      <div class="card"><h3>Performa mitra</h3><div class="sub">Nilai pesanan yang dibawa</div>
        <div class="mini">${d.partners.length ? d.partners.map(p => `<div class="m"><div><b>${esc(p.name)}</b><small>${p.code} · ${p.orders} pesanan</small></div><div class="r"><b>${money(p.value)}</b></div></div>`).join('') : '<div class="empty">Belum ada mitra.</div>'}</div></div>
    </div>
    <div class="card"><h3>Aktivitas terbaru</h3><div class="sub">Jejak operasional lintas modul</div>
      <div class="mini">${d.recent.map(a => `<div class="m"><div><b>${esc(a.text)}</b><small>${dtt(a.at)} · ${esc(a.user || 'sistem')}</small></div></div>`).join('') || '<div class="empty">Belum ada aktivitas.</div>'}</div></div>`;
  v.querySelectorAll('[data-go]').forEach(q => q.onclick = () => go(q.dataset.go));
  if(typeof pulsePIH==='function')pulsePIH(v).catch(err);
  $('#refresh').onclick = render;
  if(['owner','admin','ops'].includes(BOOT.user.role))$('#newOrder').onclick = () => orderForm(); else $('#newOrder').hidden=true;
};

/* ---- leads ---- */
const LEAD_STATUS = ['lead_baru', 'dihubungi', 'konsultasi', 'penawaran', 'negosiasi', 'closing', 'tidak_jadi'];
PAGES.leads = async v => {
  const [rows, services] = await Promise.all([api('/api/leads'), api('/api/services')]);
  v.innerHTML = head('CRM — Calon Pelanggan', 'Kelola pipeline dari lead baru hingga closing.',
    `<button class="btn gold sm" id="add">＋ Lead Baru</button>`) + '<div id="t"></div>';
  deskContacts(rows,'leads',services);
  const svc = id => services.find(s => s.id == id)?.name || '—';
  table($('#t'), {
    id: 'leads', rows, search: ['name', 'phone', 'email', 'notes'], placeholder: 'Cari nama, WhatsApp, email…',
    filters: [{ key: 'status', label: 'Status', options: LEAD_STATUS.map(s => ({ v: s, l: s.replace('_', ' ') })) }, { key: 'source', label: 'Sumber', options: ['whatsapp', 'facebook', 'instagram', 'website', 'referensi', 'mitra'].map(s => ({ v: s, l: s })) }],
    cols: [
      { key: 'name', label: 'Calon pelanggan', render: r => `<b>${esc(r.name)}</b><small>${esc(r.phone)}</small>` },
      { key: 'source', label: 'Sumber', render: r => `<span class="chip gray">${esc(r.source || '—')}</span>` },
      { key: 'service_id', label: 'Layanan', render: r => esc(svc(r.service_id)) },
      { key: 'offer', label: 'Penawaran', num: true, render: r => (r.offer==null?'Sesuai penawaran':money(r.offer)) },
      { key: 'status', label: 'Status', render: r => chip(r.status) },
      { key: 'created_at', label: 'Masuk', render: r => dt(r.created_at) }
    ],
    rowActs: r => `<button class="iconbtn" data-act="edit" title="Ubah">✎</button><button class="iconbtn" data-act="conv" title="Konversi">⇄</button><button class="iconbtn del" data-act="del" title="Arsipkan">🗑</button>`,
    onRow: r => U.drawer('Lead: ' + r.name, `<dl class="kv"><dt>Nama</dt><dd>${esc(r.name)}</dd><dt>WhatsApp</dt><dd>${esc(r.phone)}</dd><dt>Email</dt><dd>${esc(r.email || '—')}</dd><dt>Sumber</dt><dd>${esc(r.source)}</dd><dt>Layanan</dt><dd>${esc(svc(r.service_id))}</dd><dt>Penawaran</dt><dd>${(r.offer==null?'Sesuai penawaran':money(r.offer))}</dd><dt>Status</dt><dd>${chip(r.status)}</dd><dt>Catatan</dt><dd>${esc(r.notes || '—')}</dd></dl>`,
      `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/${esc(r.phone)}?text=${encodeURIComponent('Halo ' + r.name + ', dari Praktisi Izin Hukum…')}">WhatsApp</a><button class="btn gold sm" onclick="U.closeDrawer();location.hash='#/admin/leads'">Tutup</button>`),
    onAct: async (act, r) => {
      if (act === 'edit') leadForm(r, services);
      if (act === 'conv') { try { const res = await api(`/api/leads/${r.id}/convert`, { method: 'POST', body: {} }); ok(res.merged ? 'Lead digabung dengan klien yang sudah ada' : 'Lead dikonversi menjadi klien'); render(); } catch (e) { err(e); } }
      if (act === 'del') { await api(`/api/leads/${r.id}`, { method: 'DELETE' }); render(); U.toast('Lead diarsipkan', 'warn', { label: 'Urungkan', fn: async () => { await api(`/api/leads/${r.id}/restore`, { method: 'POST', body: {} }); render(); } }); }
    }
  });
  $('#add').onclick = () => leadForm(null, services);
};
function leadForm(r, services) {
  formDrawer(r ? 'Ubah Lead' : 'Lead Baru', [
    { name: 'name', label: 'Nama calon pelanggan', required: true },
    { name: 'phone', label: 'Nomor WhatsApp', required: true, ph: '628xxxxxxxxxx', half: true },
    { name: 'email', label: 'Email', type: 'email', half: true },
    { name: 'source', label: 'Sumber', type: 'select', options: ['whatsapp', 'facebook', 'instagram', 'website', 'referensi', 'mitra'].map(s => ({ v: s, l: s })), half: true },
    { name: 'service_id', label: 'Layanan diminati', type: 'select', options: services.filter(s=>s.active||s.id==r?.service_id).map(s => ({ v: s.id, l: s.name })), half: true },
    { name: 'offer', label: 'Harga penawaran (Rp)', type: 'number', half: true },
    { name: 'status', label: 'Status follow-up', type: 'select', options: LEAD_STATUS.map(s => ({ v: s, l: s.replace('_', ' ') })), half: true },
    { name: 'notes', label: 'Catatan konsultasi', type: 'textarea' }
  ], r || { status: 'lead_baru', source: 'whatsapp' }, async d => {
    d.offer = d.offer===''?null:Number(d.offer); d.service_id = Number(d.service_id);
    if (r) await api(`/api/leads/${r.id}`, { method: 'PUT', body: d }); else await api('/api/leads', { method: 'POST', body: d });
    ok('Lead tersimpan'); render();
  });
}

/* ---- clients ---- */
PAGES.clients = async v => {
  const rows = await api('/api/clients');
  v.innerHTML = head('Klien & Badan Hukum', 'Satu klien dapat memiliki banyak badan hukum dan banyak pesanan.',
    `<button class="btn gold sm" id="add">＋ Klien Baru</button>`) + '<div id="t"></div>';
  deskContacts(rows,'clients');
  table($('#t'), {
    id: 'clients', rows, search: ['name', 'phone', 'email', 'code'], placeholder: 'Cari nama, kode, WhatsApp…',
    filters: [{ key: 'status', label: 'Status', options: [{ v: 'active', l: 'Aktif' }, { v: 'dormant', l: 'Dormant' }, { v: 'blacklist', l: 'Blacklist' }] }],
    cols: [
      { key: 'code', label: 'Kode', render: r => `<b>${esc(r.code)}</b>` },
      { key: 'name', label: 'Klien', render: r => `<b>${esc(r.name)}</b><small>${esc(r.phone)}</small>` },
      { key: 'email', label: 'Email', render: r => esc(r.email || '—') },
      { key: 'source', label: 'Sumber', render: r => `<span class="chip ${r.partner_id ? 'violet' : 'gray'}">${esc(r.source || '—')}</span>` },
      { key: 'status', label: 'Status', render: r => chip(r.status === 'active' ? 'active_s' : r.status) },
      { key: 'created_at', label: 'Terdaftar', render: r => dt(r.created_at) }
    ],
    rowActs: () => `<button class="iconbtn" data-act="edit">✎</button><button class="iconbtn del" data-act="del">🗑</button>`,
    onRow: clientDetail,
    onAct: async (a, r) => {
      if (a === 'edit') clientForm(r);
      if (a === 'del') { await api(`/api/clients/${r.id}`, { method: 'DELETE' }); render(); U.toast('Klien diarsipkan', 'warn', { label: 'Urungkan', fn: async () => { await api(`/api/clients/${r.id}/restore`, { method: 'POST', body: {} }); render(); } }); }
    }
  });
  $('#add').onclick = () => clientForm();
};
function clientForm(r) {
  formDrawer(r ? 'Ubah Klien' : 'Klien Baru', [
    { name: 'name', label: 'Nama klien / penanggung jawab', required: true },
    { name: 'phone', label: 'WhatsApp', required: true, half: true },
    { name: 'email', label: 'Email', type: 'email', half: true },
    { name: 'address', label: 'Alamat', type: 'textarea', rows: 2 },
    { name: 'source', label: 'Sumber', type: 'select', options: ['website', 'whatsapp', 'instagram', 'facebook', 'referensi', 'mitra'].map(s => ({ v: s, l: s })), half: true },
    { name: 'status', label: 'Status', type: 'select', options: [{ v: 'active', l: 'Aktif' }, { v: 'dormant', l: 'Dormant' }, { v: 'blacklist', l: 'Blacklist' }], half: true },
    { name: 'notes', label: 'Catatan internal', type: 'textarea', hint: 'Tidak ditampilkan kepada klien.' }
  ], r || { status: 'active', source: 'website' }, async d => {
    if (!r) d.code = 'KLN-' + Date.now().toString().slice(-5);
    if (r) await api(`/api/clients/${r.id}`, { method: 'PUT', body: d }); else await api('/api/clients', { method: 'POST', body: d });
    ok('Klien tersimpan'); render();
  });
}
async function clientDetail(c) {
  const d = await api(`/api/clients/${c.id}/detail`);
  drawer('Klien: ' + c.name, `
    <div class="sect"><h4>Identitas</h4><dl class="kv"><dt>Kode</dt><dd>${esc(c.code)}</dd><dt>WhatsApp</dt><dd>${esc(c.phone)}</dd><dt>Email</dt><dd>${esc(c.email || '—')}</dd><dt>Alamat</dt><dd>${esc(c.address || '—')}</dd><dt>Sumber</dt><dd>${esc(c.source)}</dd></dl></div>
    <div class="sect"><h4>Badan hukum (${d.entities.length})</h4><div class="mini">${d.entities.map(e => `<div class="m"><div><b>${esc(e.name)}</b><small>${esc(e.kind)} · NPWP ${esc(e.npwp || '—')} · NIB ${esc(e.nib || '—')}</small></div><div class="r">${chip(e.status === 'aktif' ? 'active_s' : 'pending')}</div></div>`).join('') || '<div class="empty">Belum ada badan hukum.</div>'}</div>
      <button class="btn ghost sm" id="addEnt" style="margin-top:10px">＋ Tambah badan hukum</button></div>
    <div class="sect"><h4>Pesanan (${d.orders.length})</h4><div class="mini">${d.orders.map(o => `<div class="m"><div><b>${esc(o.code)}</b><small>${dt(o.ordered_at)} · ${money(o.total)}</small></div><div class="r">${chip(o.status)}<button class="iconbtn" data-open="${o.id}">→</button></div></div>`).join('') || '<div class="empty">Belum ada pesanan.</div>'}</div></div>
    <div class="sect"><h4>Tagihan & pembayaran</h4><div class="mini">${d.invoices.map(i => `<div class="m"><div><b>${esc(i.code)}</b><small>${dt(i.issued_at)} · ${esc(i.audience)}</small></div><div class="r">${chip(i.status)}<b>${money(i.total)}</b></div></div>`).join('') || '<div class="empty">Belum ada invoice.</div>'}
      ${d.payments.map(p => `<div class="m"><div><b>${esc(p.code)}</b><small>${dt(p.paid_at)} · ${esc(p.method)}</small></div><div class="r">${chip(p.status)}<b>${money(p.amount)}</b></div></div>`).join('')}</div></div>
    <div class="sect"><h4>Dokumen (${d.documents.length})</h4>${folders(d.documents,true,true)}</div>`,
    `<button class="btn ghost sm" onclick="U.closeDrawer()">Tutup</button><button class="btn gold sm" id="mkOrder">＋ Pesanan untuk klien ini</button>`);
  $('#mkOrder').onclick = () => { closeDrawer(); orderForm({ client_id: c.id }); };
  $('#drawerBody').insertAdjacentHTML('afterbegin','<button class="btn ghost sm" id="clientHistory">Riwayat komunikasi</button>');
  $('#clientHistory').onclick=()=>openNotes('client',c.id,c.name);
  $('#addEnt').onclick = () => entityForm(c.id);
  U.$$('[data-open]').forEach(b => b.onclick = () => { closeDrawer(); go('orders', b.dataset.open); });
}
function entityForm(client_id, e) {
  formDrawer(e ? 'Ubah Badan Hukum' : 'Badan Hukum Baru', [
    { name: 'name', label: 'Nama badan hukum', required: true },
    { name: 'kind', label: 'Jenis', type: 'select', options: ['PT', 'PT_PERORANGAN', 'CV', 'FIRMA', 'YAYASAN', 'PERSEKUTUAN_PERDATA'].map(x => ({ v: x, l: x.replace('_', ' ') })), half: true },
    { name: 'status', label: 'Status', type: 'select', options: [{ v: 'proses', l: 'Proses' }, { v: 'aktif', l: 'Aktif' }, { v: 'perubahan', l: 'Perubahan' }, { v: 'bubar', l: 'Bubar' }], half: true },
    { name: 'npwp', label: 'NPWP', half: true }, { name: 'nib', label: 'NIB', half: true }
  ], e || { kind: 'PT', status: 'proses' }, async d => {
    if (e) await api(`/api/entities/${e.id}`, { method: 'PUT', body: { ...d, data: e.data ? JSON.parse(e.data) : {} } });
    else await api('/api/entities', { method: 'POST', body: { ...d, client_id, data: {} } });
    ok('Badan hukum tersimpan'); closeDrawer(); render();
  });
}

/* ---- orders ---- */
PAGES.orders = async (v, id) => id ? orderDetail(v, id) : orderList(v);
async function orderList(v) {
  const rows = await api('/api/orders');
  v.innerHTML = head('Pesanan', 'Pesanan induk membawahi item pekerjaan, dokumen, dan tagihan.',
    `<button class="btn gold sm" id="add">＋ Pesanan Baru</button>`) + '<div id="t"></div>';
  table($('#t'), {
    id: 'orders', rows, search: ['code', 'client', 'partner'], placeholder: 'Cari nomor pesanan atau klien…',
    filters: [{ key: 'status', label: 'Status', options: ['draft', 'confirmed', 'in_progress', 'on_hold', 'completed', 'cancelled'].map(s => ({ v: s, l: s.replace('_', ' ') })) },
    { key: 'channel', label: 'Kanal', options: [{ v: 'langsung', l: 'Langsung' }, { v: 'mitra', l: 'Mitra' }] }],
    cols: [
      { key: 'code', label: 'Nomor', render: r => `<b>${esc(r.code)}</b><small>${dt(r.ordered_at)}</small>` },
      { key: 'client', label: 'Klien', render: r => `<b>${esc(r.client)}</b><small>${r.partner ? esc(r.partner_code + ' · ' + r.partner) : 'Langsung'}</small>` },
      { key: 'total', label: 'Nilai', num: true, render: r => money(r.total) },
      { key: 'outstanding', label: 'Sisa tagihan', num: true, render: r => r.outstanding > 0 ? `<span style="color:#FFC078">${money(r.outstanding)}</span>` : '<span style="color:#4ADE9E">Lunas</span>' },
      { key: 'status', label: 'Status', render: r => chip(r.status) + (r.hold_reason ? `<small>${esc(r.hold_reason)}</small>` : '') },
      { key: 'due_at', label: 'Target', render: r => dt(r.due_at) }
    ],
    onRow: r => go('orders', r.id)
  });
  $('#add').onclick = () => orderForm();
}
async function orderForm(pre = {}) {
  const [clients, allServices, partners, entities] = await Promise.all([api('/api/clients'), api('/api/services'), api('/api/partners'), api('/api/entities')]);
  const services=allServices.filter(s=>s.active).sort((a,b)=>a.sequence-b.sequence);
  if(!services.length)return err('Belum ada paket aktif.');
  drawer('Pesanan Baru', `
    <form class="form" id="dForm">
      <div class="f"><label>Klien *</label><select name="client_id" class="inp" required>${clients.map(c => `<option value="${c.id}" ${pre.client_id == c.id ? 'selected' : ''}>${esc(c.name)} — ${esc(c.phone)}</option>`).join('')}</select></div>
      <div class="f"><label>Badan hukum terkait</label><select name="entity_id" class="inp"><option value="">— belum ada / belum ditentukan —</option>${entities.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.kind)})</option>`).join('')}</select></div>
      <div class="f"><label>Sumber pesanan</label><select name="partner_id" class="inp"><option value="">Langsung (tanpa mitra)</option>${partners.map(p => `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)} (${esc(p.model)})</option>`).join('')}</select><span class="hint">Model komersial dan harga mengikuti mitra terpilih, dikunci pada pesanan ini.</span></div>
      <div class="f"><label>Item layanan *</label><div id="itemBox" class="mini"></div><button type="button" class="btn ghost sm" id="addItem" style="margin-top:8px">＋ Tambah item</button></div>
      <div class="f"><label>Voucher untuk harga publik</label><input class="inp" name="voucher"></div><div class="f"><label>Target selesai</label><input type="date" name="due_at" class="inp"></div>
      <div class="f"><label>Catatan internal</label><textarea name="notes" class="inp" rows="2"></textarea></div>
      <div class="m" style="background:var(--panel);border:1px solid var(--dline);border-radius:10px;padding:12px"><b>Total: <span id="sum">Rp0</span></b></div>
    </form>`, `<button class="btn ghost sm" onclick="U.closeDrawer()">Batal</button><button class="btn gold sm" id="dSubmit">Buat Pesanan</button>`);
  const box = $('#itemBox');
  let special=[];
  const source=$('#dForm [name=partner_id]');
  const currentPrice=s=>source.value?(special.find(i=>i.service_id==s.id)?.price??special.find(i=>i.service_id==s.id)?.tier_price??s.partner_default??s.price):s.price;
  source.onchange=async()=>{
   const id=source.value;$('#dSubmit').disabled=true;
   try{
    const list=id?await api('/api/partner-prices/'+id):[];
    if(id!==source.value)return;
    special=list;box.querySelectorAll('.svc').forEach(el=>el.dispatchEvent(new Event('change')));$('#dSubmit').disabled=false;
   }catch(e){err(e)}
  };
  function addRow() {
    const div = document.createElement('div'); div.className = 'm';
    div.innerHTML = `<select class="inp svc" style="flex:1">${services.map(s => `<option value="${s.id}" data-p="${s.price}">${esc(s.name)}</option>`).join('')}</select>
      <input type="number" class="inp price" style="width:140px" value="${currentPrice(services[0])??''}" required min="1" placeholder="Isi penawaran"><button type="button" class="iconbtn del">✕</button>`;
    box.appendChild(div);
    div.querySelector('.svc').onchange = e => { div.querySelector('.price').value = currentPrice(services.find(s=>s.id==e.target.value))??''; sum(); };
    div.querySelector('.price').oninput = sum;
    div.querySelector('.del').onclick = () => { div.remove(); sum(); };
    sum();
  }
  function sum() { $('#sum').textContent = money([...box.querySelectorAll('.price')].reduce((a, i) => a + Number(i.value || 0), 0)); }
  $('#addItem').onclick = addRow; addRow();
  $('#dSubmit').onclick = async () => {
    if (!validForm()) return;
    const d = readForm();
    const items = [...box.querySelectorAll('.m')].map(m => ({ service_id: Number(m.querySelector('.svc').value), price: Number(m.querySelector('.price').value) }));
    try {
      const res = await api('/api/orders', { method: 'POST', body: { client_id: Number(d.client_id), entity_id: d.entity_id ? Number(d.entity_id) : null, partner_id: d.partner_id ? Number(d.partner_id) : null, due_at: d.due_at || null, notes: d.notes, voucher:d.voucher, items } });
      ok('Pesanan ' + res.code + ' dibuat'); closeDrawer(); go('orders', res.id);
    } catch (e) { err(e); }
  };
}
async function orderDetail(v, id) {
  const d = await api('/api/orders/' + id); const o = d.order;
  const canEdit = ['owner', 'admin', 'ops'].includes(BOOT.user.role);
  const canFin = ['owner', 'admin', 'finance'].includes(BOOT.user.role);
  v.innerHTML = head(`${o.code}`, `${esc(o.client)} · ${o.partner ? esc(o.partner_code + ' ' + o.partner) : 'Penjualan langsung'} · ${money(o.total)}`,
    `<button class="btn ghost sm" id="back">← Daftar</button>${canFin ? '<button class="btn blue sm" id="mkInv">▦ Buat Invoice</button>' : ''}${canEdit ? '<button class="btn gold sm" id="trans">Ubah Status</button>' : ''}`) +
    `<div class="grid3">
      <div class="card"><h3>Status pesanan</h3><div class="sub">Empat dimensi terpisah</div>
        <dl class="kv"><dt>Siklus</dt><dd>${chip(o.status)}</dd><dt>Alasan tunda</dt><dd>${esc(o.hold_reason || '—')}</dd>
        <dt>Data lengkap</dt><dd>${o.data_complete_at ? `<span class="chip green">${dt(o.data_complete_at)}</span>` : '<span class="chip amber">Belum</span>'}</dd>
        <dt>Target</dt><dd>${dt(o.due_at)}</dd><dt>Badan hukum</dt><dd>${esc(o.entity || '—')}</dd></dl></div>
      <div class="card"><h3>Ringkasan tagihan</h3><div class="sub">Dihitung dari alokasi pembayaran</div>
        ${d.invoices.length ? d.invoices.map(i => { const billed = i.terms.reduce((a, t) => a + t.amount, 0), paid = i.terms.reduce((a, t) => a + t.paid, 0);
      return `<div style="margin-bottom:14px"><div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><b style="font-size:13px">${esc(i.code)}</b>${chip(i.status)}<a class="iconbtn" style="margin-left:auto" target="_blank" href="/api/invoices/${i.id}/pdf">PDF</a></div>
        ${progress(billed ? paid / billed * 100 : 0, 'green')}<small style="color:var(--d3);font-size:11px">${money(paid)} dari ${money(billed)}</small></div>`; }).join('') : '<div class="empty">Belum ada invoice.</div>'}</div>
      <div class="card"><h3>Biaya & margin</h3><div class="sub">${canFin ? 'HPP tercatat pada pesanan ini' : 'Akses keuangan terbatas'}</div>
        ${canFin ? (() => { const hpp = d.expenses.filter(e => e.kind === 'hpp').reduce((a, e) => a + e.amount, 0);
      return `<dl class="kv"><dt>Nilai jual</dt><dd>${money(o.total)}</dd><dt>HPP</dt><dd>${money(hpp)}</dd><dt>Margin</dt><dd style="color:#4ADE9E"><b>${money(o.total - hpp)}</b></dd></dl>
        <div class="mini" style="margin-top:12px">${d.expenses.map(e => `<div class="m"><div><b>${esc(e.category)}</b><small>${esc(e.vendor || 'Internal')}</small></div><div class="r">${chip(e.status === 'paid' ? 'paid' : 'unpaid')}<b>${money(e.amount)}</b></div></div>`).join('') || '<div class="empty">Belum ada biaya.</div>'}</div>`; })() : '<div class="empty">Hanya peran keuangan yang dapat melihat biaya.</div>'}</div>
    </div>
    <div class="tabs" id="tabs"><button class="tab on" data-t="work">Pengerjaan</button><button class="tab" data-t="docs">Dokumen (${d.documents.length})</button><button class="tab" data-t="act">Riwayat (${d.activity.length})</button></div>
    <div id="tabBody"></div>`;
  $('#back').onclick = () => go('orders');
  if ($('#mkInv')) $('#mkInv').onclick = () => invoiceForm(o);
  if ($('#trans')) $('#trans').onclick = () => transitionForm(o);
  const tabs = { work: () => workTab(d, canEdit), docs: () => docsTab(d), act: () => actTab(d) };
  function show(t) { U.$$('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#tabBody').innerHTML = ''; tabs[t](); }
  U.$$('#tabs .tab').forEach(b => b.onclick = () => show(b.dataset.t));
  show(location.hash.endsWith('/docs')?'docs':'work');
}
function workTab(d, canEdit) {
  const host = $('#tabBody');
  host.innerHTML = d.items.map(it => {
    const done = it.stages.filter(s => s.status === 'done').length;
    const pct = Math.round(done / it.stages.length * 100);
    return `<div class="card" style="margin-bottom:16px">
      <h3>${esc(it.name)} ${chip(it.status)}<span class="pill">${money(it.price)}</span></h3>
      <div class="sub">${done}/${it.stages.length} tahap · target ${dt(it.due_at)}</div>
      ${progress(pct)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:18px" class="two-col">
        <div><h4 style="font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--gold);margin-bottom:10px">Checklist persyaratan</h4>
          <div class="checks">${it.checks.map(c => `<div class="ck ${c.done ? 'on' : ''}" data-ck="${c.key}" data-item="${it.id}"><span class="box">${c.done ? '✓' : ''}</span><span>${esc(c.label)}${c.required ? ' *' : ''}</span><span class="kind">${c.kind}</span></div>`).join('')}</div></div>
        <div><h4 style="font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--gold);margin-bottom:10px">Tahap pengerjaan</h4>
          <div class="stepper">${it.stages.map(s => `<div class="st ${s.status}"><div class="b">${s.status === 'done' ? '✓' : s.status === 'waiting' ? '⏱' : s.status === 'revision' ? '!' : ''}</div>
            <div class="c"><b>${esc(s.name)}</b><small>${s.kind === 'third' ? 'Pihak berwenang / notaris independen' : s.kind === 'client' ? 'Data dari klien' : s.kind === 'qa' ? 'Pemeriksaan mutu' : 'Internal'}${s.done_at ? ' · ' + dt(s.done_at) : ''}</small>
            ${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
            ${canEdit && s.status !== 'done' ? `<div class="acts"><button class="btn ghost sm" data-st="${s.id}" data-a="done">Selesaikan</button><button class="btn ghost sm" data-st="${s.id}" data-a="wait">Tunggu pihak ketiga</button><button class="btn ghost sm" data-st="${s.id}" data-a="revision">Minta revisi</button></div>` : ''}
            </div></div>`).join('')}</div></div>
      </div></div>`;
  }).join('');
  host.querySelectorAll('[data-ck]').forEach(el => el.onclick = async () => {
    if (!canEdit) return warn('Peran Anda tidak dapat mengubah checklist');
    try { const r = await api(`/api/items/${el.dataset.item}/check`, { method: 'POST', body: { key: el.dataset.ck, done: !el.classList.contains('on') } });
      if (r.complete) ok('Gerbang data lengkap terpenuhi — SLA mulai dihitung'); render(); } catch (e) { err(e); }
  });
  host.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    formDrawer(a === 'done' ? 'Selesaikan tahap' : a === 'wait' ? 'Tandai menunggu pihak ketiga' : 'Minta revisi', [
      { name: 'note', label: 'Catatan internal', type: 'textarea', required: a !== 'done' },
      ...(a === 'done' ? [{ name: 'client_note', label: 'Pesan untuk klien', type: 'textarea', hint: 'Hanya teks ini yang tampil di portal klien.' }] : [])
    ], {}, async dd => { await api(`/api/stages/${b.dataset.st}/advance`, { method: 'POST', body: { action: a, ...dd } }); ok('Tahap diperbarui'); render(); });
  });
}
function docsTab(d) {
  const host = $('#tabBody');
  host.innerHTML = `<div style="margin-bottom:14px"><button class="btn gold sm" id="up">＋ Unggah dokumen</button></div>
    <div class="docgrid">${d.documents.map(x => `<div class="doc" data-doc="${x.id}"><div class="ic">PDF</div><b>${esc(x.title)}</b><small>${esc(x.category)} · v${x.version}</small>
      <div class="f">${chip(x.state)}${x.rel_client ? '<span class="chip green">klien</span>' : ''}${x.rel_partner ? '<span class="chip violet">mitra</span>' : ''}</div></div>`).join('') || '<div class="empty">Belum ada dokumen pada pesanan ini.</div>'}</div>`;
  workDocs(host,d);
  $('#up').onclick = () => docForm({ order_id: d.order.id, client_id: d.order.client_id });
  host.querySelectorAll('[data-doc]').forEach(el => el.onclick = () => docDetail(el.dataset.doc));
}
function actTab(d) {
  $('#tabBody').innerHTML = `<div class="card"><h3>Riwayat aktivitas</h3><div class="sub">Seluruh jejak pesanan ini</div>
    <div class="mini">${d.activity.map(a => `<div class="m"><div><b>${esc(a.text)}</b><small>${dtt(a.at)} · ${esc(a.user || 'sistem')} · ${esc(a.kind)}</small></div></div>`).join('') || '<div class="empty">Belum ada aktivitas.</div>'}</div></div>`;
}
function transitionForm(o) {
  const opts = { draft: ['confirmed', 'cancelled'], confirmed: ['in_progress', 'on_hold', 'cancelled'], in_progress: ['on_hold', 'completed', 'cancelled'], on_hold: ['in_progress', 'cancelled'], completed: [], cancelled: [] }[o.status] || [];
  if (!opts.length) return warn('Pesanan pada status ini tidak dapat diubah lagi.');
  formDrawer('Ubah Status Pesanan', [
    { name: 'to', label: 'Status tujuan', type: 'select', options: opts.map(s => ({ v: s, l: s.replace('_', ' ') })) },
    { name: 'reason', label: 'Alasan (wajib untuk penundaan)', type: 'select', options: [{ v: '', l: '—' }, ...['data_klien', 'pembayaran', 'notaris', 'pemerintah', 'internal', 'sengketa'].map(x => ({ v: x, l: x }))] }
  ], {}, async d => { await api(`/api/orders/${o.id}/transition`, { method: 'POST', body: d }); ok('Status diperbarui'); render(); });
}

function folders(rows, internal=false, compact=false) {
  const groups = new Map();
  for (const d of rows) {
    const key = d.order_id ? 'o'+d.order_id : 'c'+(d.client_id || 0);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  const rank = c => ({AKTA:1,SK:2,NPWP:3,NIB:4})[c] || 5;
  return [...groups.values()].map(files => {
    const d=files[0];
    const name=d.order_id ? d.service_names || 'Pesanan' : 'Tanpa pesanan';
    const label=[d.client,d.order_code].filter(Boolean).join(' · ');
    const cats=[...new Set(files.map(x=>x.category))].sort((a,b)=>rank(a)-rank(b));
    const isInput=x=>['KTP','KK','DATA_PENGURUS','PERSYARATAN','SYARAT_PORTAL'].includes(x.category);
    const terms=[name,label,...files.flatMap(x=>[x.title,x.doc_no,x.category,x.issuer])].join(' ');
    return `<details class="card" style="margin-bottom:12px;overflow-wrap:anywhere" data-folder="${esc(terms)}" ${groups.size===1?'open':''}>
      <summary style="cursor:pointer;line-height:1.7"><b>📁 ${esc(name)}</b> <span class="chip blue">${files.length} berkas</span>
      <div style="margin-left:18px">${esc(label)}<br><small>${esc(cats.join(' · '))}</small></div></summary>
      ${d.order_id&&!compact?`<a class="btn ghost sm" href="/api/folders/${d.order_id}/zip">Unduh ZIP</a>`:''}
      ${internal && d.order_id && !compact ? `<button class="btn ghost sm" style="margin-top:10px" data-add-order="${d.order_id}" data-client="${d.client_id}">＋ Unggah ke folder ini</button>`:''}
      <div class="docgrid" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr))">
      ${files.sort((a,b)=>Number(isInput(a))-Number(isInput(b))||rank(a.category)-rank(b.category)).map((x,i,list)=>`${(!i||isInput(list[i-1])!==isInput(x))?`<strong style="grid-column:1/-1">${isInput(x)?"Persyaratan":"Hasil dan dokumen lainnya"}</strong>`:""}<div class="doc" style="min-width:0">
        <span class="chip gray">${esc(x.category)}</span><b class="file-name">${esc(x.title)}</b>
        <small>${esc(x.doc_no || '')} ${x.version?' · v'+x.version:''}</small>
        ${x.issued_at?`<small>${esc(x.issuer || '')} · ${dt(x.issued_at)}</small>`:''}
        <div class="f" style="flex-wrap:wrap">${internal ? chip(x.state)+(x.rel_client?' <span class="chip green">klien</span>':'')+(x.rel_partner?' <span class="chip violet">mitra</span>':'')+(compact?'':`<button class="btn ghost sm" data-file="${x.id}">Detail</button>`) :
        `<a class="btn ghost sm" target="_blank" href="/api/documents/${x.id}/preview">Pratinjau</a><a class="btn gold sm" href="/api/documents/${x.id}/download">Unduh</a>`}</div></div>`).join('')}</div></details>`;
  }).join('') || '<div class="empty">Belum ada dokumen tersedia.</div>';
}
function mountFolders(host,rows,internal=false) {
  host.innerHTML='<input class="inp" type="search" aria-label="Cari folder atau dokumen" placeholder="Cari layanan, pesanan, klien atau dokumen…" style="margin-bottom:15px">'+folders(rows,internal)+'<p hidden>Tidak ada folder yang cocok.</p>';
  if(typeof folderDisplay==='function')folderDisplay(host,rows);
  const input=host.querySelector('input');
  input.oninput=()=>{
    const q=input.value.trim().toLowerCase();
    let count=0;
    host.querySelectorAll('details').forEach(el=>{
      el.hidden=!el.dataset.folder.toLowerCase().includes(q);
      if(!el.hidden) count++;
    });
    host.lastElementChild.hidden=!!count || !q;
  };
  host.querySelectorAll('[data-file]').forEach(el=>el.onclick=()=>docDetail(el.dataset.file));
  host.querySelectorAll('[data-add-order]').forEach(el=>el.onclick=()=>docForm({order_id:el.dataset.addOrder,client_id:el.dataset.client}));
}

const DOC_CATS = ['KTP', 'KK', 'DATA_PENGURUS', 'PERSYARATAN', 'AKTA', 'SK', 'NPWP', 'NIB', 'PERUBAHAN', 'BUKTI_KIRIM', 'INVOICE', 'KUITANSI', 'LAINNYA'];
PAGES.documents = async v => {
  const rows = await api('/api/documents');
  v.innerHTML = head('Arsip Dokumen', 'Dokumen privat dengan versi, rilis per audiens, dan log akses.',
    `<button class="btn gold sm" id="up">＋ Unggah Dokumen</button>`) + `<div class="tabs"><button class="tab on" id="folderMode">Folder pesanan</button><button class="tab" id="listMode">Semua berkas</button></div><div id="folders"></div><div id="t" hidden></div>`;
  mountFolders($('#folders'),rows,true);
  const mode=list=>{
    $('#folders').hidden=list; $('#t').hidden=!list;
    $('#listMode').classList.toggle('on',list); $('#folderMode').classList.toggle('on',!list);
  };
  $('#folderMode').onclick=()=>mode(false); $('#listMode').onclick=()=>mode(true);
  table($('#t'), {
    id: 'docs', rows, search: ['title', 'doc_no', 'client', 'category'], placeholder: 'Cari judul, nomor dokumen, klien…',
    filters: [{ key: 'category', label: 'Kategori', options: DOC_CATS.map(c => ({ v: c, l: c })) }, { key: 'state', label: 'Status', options: [{ v: 'draft', l: 'Draft' }, { v: 'review', l: 'Diperiksa' }, { v: 'released', l: 'Dirilis' }] }],
    cols: [
      { key: 'title', label: 'Dokumen', render: r => `<b>${esc(r.title)}</b><small>${esc(r.doc_no || 'tanpa nomor')} · v${r.version}</small>` },
      { key: 'category', label: 'Kategori', render: r => `<span class="chip ${['KTP', 'KK', 'DATA_PENGURUS'].includes(r.category) ? 'red' : 'gray'}">${esc(r.category)}</span>` },
      { key: 'client', label: 'Klien', render: r => `${esc(r.client || '—')}<small>${esc(r.order_code || '')}</small>` },
      { key: 'state', label: 'Status', render: r => chip(r.state) },
      { key: 'rel', label: 'Rilis', render: r => `${r.rel_client ? '<span class="chip green">klien</span> ' : ''}${r.rel_partner ? '<span class="chip violet">mitra</span>' : ''}${!r.rel_client && !r.rel_partner ? '<span class="chip gray">internal</span>' : ''}` },
      { key: 'created_at', label: 'Diunggah', render: r => dt(r.created_at) }
    ],
    rowActs: () => `<button class="iconbtn" data-act="open">👁</button>`,
    onRow: r => docDetail(r.id), onAct: (a, r) => docDetail(r.id)
  });
  $('#up').onclick = () => docForm();
};
async function docForm(pre = {}) {
  const [clients, orders] = await Promise.all([api('/api/clients'), api('/api/orders')]);
  formDrawer('Unggah Dokumen', [
    { name: 'title', label: 'Judul dokumen', required: true },
    { name: 'category', label: 'Kategori', type: 'select', options: DOC_CATS.map(c => ({ v: c, l: c })), half: true },
    { name: 'doc_no', label: 'Nomor dokumen', half: true },
    { name: 'client_id', label: 'Klien', type: 'select', options: clients.map(c => ({ v: c.id, l: c.name })), half: true },
    { name: 'order_id', label: 'Pesanan', type: 'select', options: [{ v: '', l: '— tidak terkait —' }, ...orders.map(o => ({ v: o.id, l: o.code + ' · ' + o.client }))], half: true },
    { name: 'issued_at', label: 'Tanggal terbit', type: 'date', half: true },
    { name: 'issuer', label: 'Penerbit', half: true },
    { name: 'file', label: 'Berkas (PDF / PNG / JPG)', type: 'file', required: true, hint: 'Gambar dinormalisasi menjadi PDF. Maksimal 15 MB.' }
  ], { client_id: pre.client_id, order_id: pre.order_id, issued_at: new Date().toISOString().slice(0, 10) }, async d => {
    const fd = new FormData();
    Object.entries(d).forEach(([k, val]) => { if (k === 'file') { if (val && val.size) fd.append('file', val); } else if (val) fd.append(k, val); });
    const r = await api('/api/documents', { method: 'POST', body: fd });
    ok(r.normalized ? 'Berkas gambar dinormalisasi ke PDF' : 'Dokumen diunggah'); render();
  }, 'Unggah');
  const client=$('#dForm [name=client_id]'), order=$('#dForm [name=order_id]');
  const sync=()=>{
    const o=orders.find(x=>x.id==order.value);
    if(o) client.value=o.client_id;
    client.disabled=!!o;
  };
  order.onchange=sync; sync();
  if(pre.order_id && !order.value) {
    order.add(new Option('Pesanan #'+pre.order_id,pre.order_id,true,true));
    client.value=pre.client_id;
  }

}
async function docDetail(id) {
  const meta = await api(`/api/documents/${id}/versions`);
  const rows = await api('/api/documents'); const d = rows.find(x => x.id == id);
  const canRelease = ['owner', 'admin', 'docs'].includes(BOOT.user.role) && d.category!=='SYARAT_PORTAL';
  drawer(d.title, `
    <div class="sect"><h4>Metadata</h4><dl class="kv"><dt>Kategori</dt><dd>${esc(d.category)}</dd><dt>Nomor</dt><dd>${esc(d.doc_no || '—')}</dd><dt>Penerbit</dt><dd>${esc(d.issuer || '—')}</dd><dt>Terbit</dt><dd>${dt(d.issued_at)}</dd><dt>Klien</dt><dd>${esc(d.client || '—')}</dd><dt>Status</dt><dd>${chip(d.state)}</dd></dl></div>
    <div class="sect"><h4>Pratinjau PDF</h4><iframe src="/api/documents/${id}/preview" style="width:100%;height:340px;border:1px solid var(--dline);border-radius:10px;background:#fff"></iframe></div>
    <div class="sect"><h4>Versi (${meta.versions.length})</h4><div class="mini">${meta.versions.map(v => `<div class="m"><div><b>Versi ${v.version}</b><small>${esc(v.reason)} · ${dtt(v.created_at)}</small></div><div class="r"><a class="iconbtn" href="/api/documents/${id}/download?version=${v.version}">↓</a></div></div>`).join('')}</div></div>
    <div class="sect"><h4>Log akses (${meta.access.length})</h4><div class="mini">${meta.access.slice(0, 12).map(a => `<div class="m"><div><b>${esc(a.user || 'sistem')}</b><small>${esc(a.action)} · ${dtt(a.at)}</small></div></div>`).join('') || '<div class="empty">Belum ada akses.</div>'}</div></div>`,
    `<a class="btn ghost sm" href="/api/documents/${id}/download">↓ Unduh</a>
     ${canRelease ? `<button class="btn ghost sm" id="newVer">＋ Versi baru</button><button class="btn blue sm" id="relP">Rilis ke mitra</button><button class="btn gold sm" id="relC">Rilis ke klien</button>` : ''}`);
  if (canRelease) {
    $('#relC').onclick = async () => { try { await api(`/api/documents/${id}/release`, { method: 'POST', body: { audience: 'klien' } }); ok('Dokumen dirilis ke klien'); closeDrawer(); render(); } catch (e) { err(e); } };
    $('#relP').onclick = async () => { try { await api(`/api/documents/${id}/release`, { method: 'POST', body: { audience: 'mitra' } }); ok('Dokumen dirilis ke mitra'); closeDrawer(); render(); } catch (e) { err(e); } };
    $('#newVer').onclick = () => formDrawer('Versi Baru', [{ name: 'reason', label: 'Alasan penggantian', type: 'textarea', required: true }, { name: 'file', label: 'Berkas baru', type: 'file', required: true }], {}, async dd => {
      const fd = new FormData(); fd.append('reason', dd.reason); fd.append('file', dd.file);
      await api(`/api/documents/${id}/version`, { method: 'POST', body: fd }); ok('Versi baru tersimpan, rilis direset untuk pemeriksaan'); render();
    }, 'Unggah versi');
  }
}

/* ---- invoices ---- */
PAGES.invoices = async v => {
  const rows = await api('/api/invoices');
  v.innerHTML = head('Invoice & Penagihan', `Mode pajak aktif: ${BOOT.settings.tax.mode}${BOOT.settings.tax.active ? '' : ' (tidak memungut PPN)'}`,
    `<button class="btn gold sm" id="add">＋ Buat Invoice</button>`) + '<div id="t"></div>';
  deskContacts(rows,'inv');
  table($('#t'), {
    id: 'inv', rows, search: ['code', 'client', 'partner', 'order_code'], placeholder: 'Cari nomor invoice, klien, pesanan…',
    filters: [{ key: 'status', label: 'Status', options: ['issued', 'partial', 'paid', 'void'].map(s => ({ v: s, l: s })) }, { key: 'audience', label: 'Ditujukan', options: [{ v: 'klien', l: 'Klien' }, { v: 'mitra', l: 'Mitra' }] }],
    cols: [
      { key: 'code', label: 'Nomor', render: r => `<b>${esc(r.code)}</b><small>${dt(r.issued_at)}</small>` },
      { key: 'client', label: 'Ditujukan', render: r => `<b>${esc(r.audience === 'mitra' ? r.partner : r.client)}</b><small>${esc(r.order_code || '')} · ${esc(r.audience)}</small>` },
      { key: 'total', label: 'Nilai', num: true, render: r => money(r.total) },
      { key: 'paid', label: 'Terbayar', num: true, render: r => money(r.paid) },
      { key: 'sisa', label: 'Sisa', num: true, render: r => money(r.billed - r.paid) },
      { key: 'status', label: 'Status', render: r => chip(r.status) },
      { key: 'due_at', label: 'Jatuh tempo', render: r => dt(r.due_at) }
    ],
    rowActs: r => `<a class="iconbtn" target="_blank" href="/api/invoices/${r.id}/pdf" title="PDF">▤</a>`,
    onRow: invoiceDetail
  });
  $('#add').onclick = async () => { const orders = await api('/api/orders'); invoiceForm(null, orders); };
};
async function invoiceForm(o, orders) {
  if (!o) {
    return formDrawer('Buat Invoice', [{ name: 'order_id', label: 'Pesanan', type: 'select', required: true, options: orders.filter(x => !['cancelled'].includes(x.status)).map(x => ({ v: x.id, l: `${x.code} · ${x.client} · ${money(x.total)}` })) }], {}, async d => {
      const ord = orders.find(x => x.id == d.order_id); closeDrawer(); invoiceForm(ord);
    }, 'Lanjut');
  }
  const half = Math.round(o.total * (BOOT.settings.dp / 100));
  const t = new Date(); const d1 = new Date(t.getTime() + 7 * 864e5).toISOString().slice(0, 10), d2 = new Date(t.getTime() + 30 * 864e5).toISOString().slice(0, 10);
  drawer('Invoice untuk ' + o.code, `
    <form class="form" id="dForm">
      <div class="m" style="background:var(--panel);border:1px solid var(--dline);border-radius:10px;padding:12px"><b>Nilai pesanan: ${money(o.total)}</b><br><small style="color:var(--d3)">Ditujukan kepada ${o.partner_id && o.model === 'reseller' ? 'mitra' : 'klien'} · mode pajak ${BOOT.settings.tax.mode}</small></div>
      <div id="terms" class="mini"></div>
      <button type="button" class="btn ghost sm" id="addTerm">＋ Tambah termin</button>
      <div class="f"><label>Catatan pada invoice</label><textarea name="notes" class="inp" rows="2"></textarea></div>
      <div class="m" style="background:var(--panel);border:1px solid var(--dline);border-radius:10px;padding:12px"><b>Sisa yang belum dialokasikan: <span id="left">${money(0)}</span></b></div>
    </form>`, `<button class="btn ghost sm" onclick="U.closeDrawer()">Batal</button><button class="btn gold sm" id="dSubmit">Terbitkan Invoice</button>`);
  const box = $('#terms');
  function row(label, amount, due) {
    const div = document.createElement('div'); div.className = 'm';
    div.innerHTML = `<input class="inp lbl" value="${label}" style="flex:1"><input type="number" class="inp amt" value="${amount}" style="width:130px"><input type="date" class="inp due" value="${due}" style="width:150px"><button type="button" class="iconbtn del">✕</button>`;
    box.appendChild(div);
    div.querySelector('.amt').oninput = calc; div.querySelector('.del').onclick = () => { div.remove(); calc(); }; calc();
  }
  function calc() { const sum = [...box.querySelectorAll('.amt')].reduce((a, i) => a + Number(i.value || 0), 0); const left = o.total - sum;
    $('#left').textContent = money(left); $('#left').style.color = left === 0 ? '#4ADE9E' : '#FF8787'; }
  $('#addTerm').onclick = () => row('Termin', 0, d2);
  row(`DP ${BOOT.settings.dp}%`, half, d1); row('Pelunasan', o.total - half, d2);
  $('#dSubmit').onclick = async () => {
    const terms = [...box.querySelectorAll('.m')].map(m => ({ label: m.querySelector('.lbl').value, amount: Number(m.querySelector('.amt').value), due_at: m.querySelector('.due').value }));
    try { const r = await api('/api/invoices', { method: 'POST', body: { order_id: o.id, terms: terms.map(t => [t.label, t.amount, t.due_at]), notes: readForm().notes } });
      ok('Invoice ' + r.code + ' terbit'); closeDrawer(); render(); } catch (e) { err(e); }
  };
}
async function invoiceDetail(i) {
  const d = await api('/api/invoices/' + i.id);
  drawer('Invoice ' + i.code, `
    <div class="sect"><h4>Ringkasan</h4><dl class="kv"><dt>Ditujukan</dt><dd>${esc(i.audience)}</dd><dt>Terbit</dt><dd>${dt(i.issued_at)}</dd><dt>Jatuh tempo</dt><dd>${dt(i.due_at)}</dd><dt>DPP</dt><dd>${money(i.subtotal)}</dd><dt>PPN</dt><dd>${money(i.tax)}</dd><dt>Total</dt><dd><b>${money(i.total)}</b></dd><dt>Status</dt><dd>${chip(i.status)}</dd></dl></div>
    <div class="sect"><h4>Termin</h4><div class="mini">${d.terms.map(t => `<div class="m"><div><b>${esc(t.label)}</b><small>Jatuh tempo ${dt(t.due_at)}</small></div><div class="r"><b>${money(t.paid)} / ${money(t.amount)}</b>${t.paid >= t.amount ? chip('paid') : chip('partial')}</div></div>`).join('')}</div></div>
    <div class="sect"><h4>Alokasi pembayaran</h4><div class="mini">${d.allocations.map(a => `<div class="m"><div><b>${esc(a.payment_code)}</b><small>${dt(a.paid_at)}</small></div><div class="r"><b>${money(a.amount)}</b></div></div>`).join('') || '<div class="empty">Belum ada pembayaran.</div>'}</div></div>
    <div class="sect"><h4>Pratinjau</h4><select class="inp" aria-label="Tema invoice" id="pdfTheme"><option value="classic">Klasik · Navy</option><option value="blue">Modern · Biru</option></select><iframe src="/api/invoices/${i.id}/pdf" style="width:100%;height:340px;border:1px solid var(--dline);border-radius:10px;background:#fff"></iframe></div>`,
    `<a class="btn ghost sm" target="_blank" href="/api/invoices/${i.id}/pdf">Buka PDF</a>${['owner', 'admin'].includes(BOOT.user.role) && i.status !== 'void' ? '<button class="btn danger sm" id="void">Batalkan invoice</button>' : ''}`);
  $('#pdfTheme').onchange=e=>{
    const link='/api/invoices/'+i.id+'/pdf?theme='+e.target.value;
    $('#drawerBody iframe').src=link;$('#drawerFoot a').href=link;
  };
  if ($('#void')) $('#void').onclick = () => formDrawer('Batalkan Invoice', [{ name: 'reason', label: 'Alasan pembatalan', type: 'textarea', required: true }], {}, async dd => {
    await api(`/api/invoices/${i.id}/void`, { method: 'POST', body: dd }); ok('Invoice dibatalkan, nomor tetap tersimpan'); render();
  }, 'Batalkan');
}

/* ---- payments ---- */
PAGES.payments = async v => {
  const rows = await api('/api/payments');
  v.innerHTML = head('Pembayaran & Rekonsiliasi', 'Verifikasi terpisah dari pengunggah; alokasi menentukan sisa tagihan.',
    `<button class="btn gold sm" id="add">＋ Catat Pembayaran</button>`) + '<div id="t"></div>';
  table($('#t'), {
    id: 'pay', rows, search: ['code', 'client', 'partner', 'note'], placeholder: 'Cari kode, pembayar, catatan…',
    filters: [{ key: 'status', label: 'Status', options: ['pending', 'verified', 'rejected'].map(s => ({ v: s, l: s })) }],
    cols: [
      { key: 'code', label: 'Kode', render: r => `<b>${esc(r.code)}</b><small>${dt(r.paid_at)}</small>` },
      { key: 'client', label: 'Pembayar', render: r => `<b>${esc(r.client || r.partner || '—')}</b><small>${esc(r.method)} · ${esc(r.account || '')}</small>` },
      { key: 'amount', label: 'Jumlah', num: true, render: r => money(r.amount) },
      { key: 'allocated', label: 'Teralokasi', num: true, render: r => money(r.allocated) },
      { key: 'status', label: 'Status', render: r => chip(r.status) },
      { key: 'verifier', label: 'Pemeriksa', render: r => esc(r.verifier || '—') }
    ],
    rowActs: r => r.status === 'verified' ? `<a class="iconbtn" target="_blank" href="/api/payments/${r.id}/receipt" title="Kuitansi">▤</a>` : `<button class="iconbtn" data-act="verify">✓</button>`,
    onRow: paymentDetail,
    onAct: async (a, r) => { if (a === 'verify') { try { const res = await api(`/api/payments/${r.id}/verify`, { method: 'POST', body: { action: 'verify' } }); ok(`Terverifikasi. Teralokasi ${money(res.allocated)}${res.unallocated ? `, sisa ${money(res.unallocated)}` : ''}`); render(); } catch (e) { err(e); } } }
  });
  $('#add').onclick = paymentForm;
};
async function paymentForm() {
  const [clients, partners] = await Promise.all([api('/api/clients'), api('/api/partners').catch(() => [])]);
  formDrawer('Catat Pembayaran', [
    { name: 'payer', label: 'Pembayar', type: 'select', required: true, options: [...clients.map(c => ({ v: 'c' + c.id, l: 'Klien · ' + c.name })), ...partners.map(p => ({ v: 'p' + p.id, l: 'Mitra · ' + p.name }))] },
    { name: 'amount', label: 'Jumlah (Rp)', type: 'number', required: true, half: true },
    { name: 'paid_at', label: 'Tanggal terima', type: 'date', required: true, half: true },
    { name: 'method', label: 'Metode', type: 'select', options: [{ v: 'transfer', l: 'Transfer bank' }, { v: 'tunai', l: 'Tunai' }, { v: 'qris', l: 'QRIS' }], half: true },
    { name: 'account', label: 'Rekening tujuan', half: true, ph: 'Nomor rekening' },
    { name: 'note', label: 'Catatan', type: 'textarea', rows: 2 },
    { name: 'proof', label: 'Bukti pembayaran', type: 'file', hint: 'Bukti identik akan ditolak otomatis.' }
  ], { paid_at: new Date().toISOString().slice(0, 10), method: 'transfer' }, async d => {
    const fd = new FormData();
    if (d.payer[0] === 'c') fd.append('client_id', d.payer.slice(1)); else fd.append('partner_id', d.payer.slice(1));
    ['amount', 'paid_at', 'method', 'account', 'note'].forEach(k => fd.append(k, d[k]));
    if (d.proof && d.proof.size) fd.append('proof', d.proof);
    await api('/api/payments', { method: 'POST', body: fd }); ok('Pembayaran dicatat, menunggu verifikasi'); render();
  }, 'Catat');
}
async function paymentDetail(p) {
  const canFin = ['owner', 'admin', 'finance'].includes(BOOT.user.role);
  drawer('Pembayaran ' + p.code, `
    <div class="sect"><h4>Rincian</h4><dl class="kv"><dt>Pembayar</dt><dd>${esc(p.client || p.partner || '—')}</dd><dt>Jumlah</dt><dd><b>${money(p.amount)}</b></dd><dt>Metode</dt><dd>${esc(p.method)}</dd><dt>Rekening</dt><dd>${esc(p.account || '—')}</dd><dt>Tanggal</dt><dd>${dt(p.paid_at)}</dd><dt>Status</dt><dd>${chip(p.status)}</dd><dt>Teralokasi</dt><dd>${money(p.allocated)}</dd><dt>Catatan</dt><dd>${esc(p.note || '—')}</dd></dl></div>
    ${p.proof ? `<div class="sect"><h4>Bukti</h4><a class="btn ghost sm" href="/api/payments/${p.id}/receipt" target="_blank">Lihat kuitansi</a></div>` : ''}`,
    `${p.status === 'verified' ? `<a class="btn ghost sm" target="_blank" href="/api/payments/${p.id}/receipt">Kuitansi PDF</a>` : canFin ? `<button class="btn danger sm" id="rej">Tolak</button><button class="btn gold sm" id="ver">Verifikasi & alokasikan</button>` : ''}`);
  if ($('#ver')) $('#ver').onclick = async () => { try { const r = await api(`/api/payments/${p.id}/verify`, { method: 'POST', body: { action: 'verify' } }); ok(`Terverifikasi · teralokasi ${money(r.allocated)}`); closeDrawer(); render(); } catch (e) { err(e); } };
  if ($('#rej')) $('#rej').onclick = async () => { try { await api(`/api/payments/${p.id}/verify`, { method: 'POST', body: { action: 'reject' } }); warn('Pembayaran ditolak'); closeDrawer(); render(); } catch (e) { err(e); } };
}

/* ---- finance ---- */
PAGES.finance = async v => {
  const [ex, jr, per, vendors, orders] = await Promise.all([api('/api/expenses'), api('/api/journal'), api('/api/periods'), api('/api/vendors'), api('/api/orders')]);
  const hpp = ex.filter(e => e.kind === 'hpp').reduce((a, e) => a + e.amount, 0);
  const opex = ex.filter(e => e.kind === 'opex').reduce((a, e) => a + e.amount, 0);
  const unpaid = ex.filter(e => e.status !== 'paid').reduce((a, e) => a + e.amount, 0);
  v.innerHTML = head('Biaya, Utang & Jurnal', 'Setiap kejadian uang menghasilkan jejak akuntansi.',
    `<button class="btn gold sm" id="add">＋ Catat Biaya</button>`) +
    `<div class="kpis"><div class="kpi violet"><small>HPP</small><b>${money(hpp)}</b><span>biaya langsung layanan</span></div>
      <div class="kpi teal"><small>Operasional</small><b>${money(opex)}</b><span>iklan, gaji, administrasi</span></div>
      <div class="kpi red"><small>Utang belum dibayar</small><b>${money(unpaid)}</b><span>kepada vendor</span></div>
      <div class="kpi gold"><small>Periode terkunci</small><b>${per.filter(p => p.locked).length}</b><span>dari ${per.length} periode</span></div></div>
    <div class="tabs" id="tabs"><button class="tab on" data-t="ex">Biaya (${ex.length})</button><button class="tab" data-t="jr">Jurnal (${jr.length})</button><button class="tab" data-t="per">Tutup Buku</button></div><div id="tb"></div>`;
  $('#add').onclick = () => formDrawer('Catat Biaya', [
    { name: 'category', label: 'Kategori biaya', required: true },
    { name: 'kind', label: 'Klasifikasi', type: 'select', options: [{ v: 'hpp', l: 'HPP — biaya langsung layanan' }, { v: 'opex', l: 'Operasional' }], half: true },
    { name: 'amount', label: 'Jumlah (Rp)', type: 'number', required: true, half: true },
    { name: 'order_id', label: 'Pesanan terkait', type: 'select', options: [{ v: '', l: '— umum —' }, ...orders.map(o => ({ v: o.id, l: o.code + ' · ' + o.client }))], half: true },
    { name: 'vendor_id', label: 'Vendor', type: 'select', options: [{ v: '', l: '— internal —' }, ...vendors.map(x => ({ v: x.id, l: x.name }))], half: true },
    { name: 'status', label: 'Status pembayaran', type: 'select', options: [{ v: 'unpaid', l: 'Belum dibayar (utang)' }, { v: 'paid', l: 'Sudah dibayar (kas)' }], half: true },
    { name: 'date', label: 'Tanggal', type: 'date', half: true },
    { name: 'note', label: 'Catatan', type: 'textarea', rows: 2 }
  ], { date: new Date().toISOString().slice(0, 10), kind: 'hpp', status: 'unpaid' }, async d => {
    await api('/api/expenses', { method: 'POST', body: { ...d, amount: Number(d.amount), order_id: d.order_id || null, vendor_id: d.vendor_id || null } }); ok('Biaya tercatat'); render();
  });
  const tabs = {
    ex: () => table($('#tb'), { id: 'ex', rows: ex, search: ['code', 'category', 'vendor', 'order_code'], filters: [{ key: 'kind', label: 'Jenis', options: [{ v: 'hpp', l: 'HPP' }, { v: 'opex', l: 'Operasional' }] }, { key: 'status', label: 'Status', options: [{ v: 'unpaid', l: 'Belum dibayar' }, { v: 'paid', l: 'Dibayar' }] }],
      cols: [{ key: 'code', label: 'Kode', render: r => `<b>${esc(r.code)}</b><small>${dt(r.date)}</small>` }, { key: 'category', label: 'Kategori', render: r => `<b>${esc(r.category)}</b><small>${esc(r.vendor || 'Internal')} ${r.order_code ? '· ' + esc(r.order_code) : ''}</small>` }, { key: 'kind', label: 'Jenis', render: r => chip(r.kind) }, { key: 'amount', label: 'Jumlah', num: true, render: r => money(r.amount) }, { key: 'status', label: 'Status', render: r => chip(r.status === 'paid' ? 'paid' : 'unpaid') }],
      rowActs: r => r.status !== 'paid' ? `<button class="iconbtn" data-act="pay" title="Bayar">✓</button>` : '',
      onAct: async (a, r) => { if (a === 'pay') { try { await api(`/api/expenses/${r.id}/pay`, { method: 'POST', body: {} }); ok('Utang dibayar'); render(); } catch (e) { err(e); } } } }),
    jr: () => table($('#tb'), { id: 'jr', rows: jr, search: ['ref', 'account', 'memo'], placeholder: 'Cari referensi, akun…',
      cols: [{ key: 'date', label: 'Tanggal', render: r => dt(r.date) }, { key: 'ref', label: 'Referensi', render: r => `<b>${esc(r.ref)}</b>` }, { key: 'account', label: 'Akun', render: r => `<span class="chip gray">${esc(r.account)}</span>` }, { key: 'debit', label: 'Debit', num: true, render: r => r.debit ? money(r.debit) : '—' }, { key: 'credit', label: 'Kredit', num: true, render: r => r.credit ? money(r.credit) : '—' }, { key: 'memo', label: 'Uraian' }] }),
    per: () => { $('#tb').innerHTML = `<div class="card"><h3>Tutup buku bulanan</h3><div class="sub">Periode terkunci menolak pencatatan baru; koreksi dilakukan pada periode berjalan.</div>
      <div class="mini">${per.map(p => `<div class="m"><div><b>${p.month}</b><small>${p.locked ? 'Terkunci' : 'Terbuka'}</small></div><div class="r">${p.locked ? chip('paid') : chip('pending')}${['owner', 'admin'].includes(BOOT.user.role) ? `<button class="btn ghost sm" data-lock="${p.month}">${p.locked ? 'Buka' : 'Kunci'}</button>` : ''}</div></div>`).join('') || '<div class="empty">Belum ada periode.</div>'}</div></div>`;
      U.$$('[data-lock]').forEach(b => b.onclick = async () => { await api(`/api/periods/${b.dataset.lock}/lock`, { method: 'POST', body: {} }); ok('Status periode diubah'); render(); }); }
  };
  U.$$('#tabs .tab').forEach(b => b.onclick = () => { U.$$('#tabs .tab').forEach(x => x.classList.remove('on')); b.classList.add('on'); $('#tb').innerHTML = ''; tabs[b.dataset.t](); });
  tabs.ex();
};

/* ---- reports ---- */
const REPORTS = [['sales', 'Penjualan'], ['pnl', 'Laba Rugi'], ['cash', 'Arus Kas'], ['ar', 'Piutang'], ['ap', 'Utang'], ['profit-order', 'Laba per Pesanan'], ['profit-service', 'Laba per Layanan'], ['partners', 'Performa Mitra']];
PAGES.reports = async v => {
  v.innerHTML = head('Laporan Bisnis', 'Setiap angka dapat ditelusuri ke transaksi sumber; ekspor PDF dan CSV.',
    `<input type="date" class="inp" id="from"><input type="date" class="inp" id="to"><a class="btn ghost sm" id="csv">↓ CSV</a><a class="btn gold sm" id="pdf">↓ PDF</a>`) +
    `<div class="tabs" id="tabs">${REPORTS.map((r, i) => `<button class="tab ${i === 0 ? 'on' : ''}" data-r="${r[0]}">${r[1]}</button>`).join('')}</div><div id="rp"></div>`;
  let cur = 'sales';
  async function load() {
    const q = `from=${$('#from').value}&to=${$('#to').value}`;
    $('#csv').href = `/api/reports/${cur}/export?format=csv&${q}`; $('#pdf').href = `/api/reports/${cur}/export?format=pdf&${q}`;
    const d = await api(`/api/reports/${cur}?${q}`);
    $('#rp').innerHTML = `${d.summary ? `<div class="kpis">${d.summary.map(s => `<div class="kpi gold"><small>${esc(s.label)}</small><b>${esc(s.value)}</b></div>`).join('')}</div>` : ''}
      <div class="tbl-wrap"><div class="tbl-scroll"><table class="tbl"><thead><tr>${d.cols.map(c => `<th class="${c.align === 'right' ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${d.rows.length ? d.rows.map(r => `<tr>${d.cols.map(c => `<td class="${c.align === 'right' ? 'num' : ''}">${esc(r[c.key])}</td>`).join('')}</tr>`).join('') : '<tr><td colspan="99"><div class="empty"><b>Tidak ada data</b>Ubah rentang periode atau pilih laporan lain.</div></td></tr>'}</tbody></table></div>
      <div class="tbl-foot">${d.rows.length} baris · ${esc(d.title)}</div></div>`;
  }
  U.$$('#tabs .tab').forEach(b => b.onclick = () => { U.$$('#tabs .tab').forEach(x => x.classList.remove('on')); b.classList.add('on'); cur = b.dataset.r; load(); });
  $('#from').onchange = load; $('#to').onchange = load;
  load();
};

/* ---- partners / vendors / services / users / audit / tickets ---- */
PAGES.partners = async v => {
  const rows = await api('/api/partners');
  v.innerHTML = head('Jaringan Mitra', 'Model komersial, harga khusus, dan batas kredit per mitra.', `<button class="btn gold sm" id="add">＋ Mitra Baru</button>`) + '<div id="t"></div>';
  deskContacts(rows,'pt');
  table($('#t'), { id: 'pt', rows, search: ['code', 'name', 'pic'],
    cols: [{ key: 'code', label: 'Kode', render: r => `<b>${esc(r.code)}</b>` }, { key: 'name', label: 'Mitra', render: r => `<b>${esc(r.name)}</b><small>${esc(r.pic)} · ${esc(r.phone)}</small>` }, { key: 'tier', label: 'Tier', render: r => `<span class="chip gold">${esc(r.tier)}</span>` }, { key: 'model', label: 'Model', render: r => `<span class="chip ${r.model === 'reseller' ? 'blue' : 'violet'}">${esc(r.model)}</span>` }, { key: 'credit_limit', label: 'Batas kredit', num: true, render: r => money(r.credit_limit) }, { key: 'status', label: 'Status', render: r => chip(r.status === 'active' ? 'active_s' : 'rejected') }],
    rowActs: () => `<button class="iconbtn" data-act="price" title="Harga">₹</button><button class="iconbtn" data-act="edit">✎</button>`,
    onRow: partnerDetail,
    onAct: async (a, r) => { if (a === 'edit') partnerForm(r); if (a === 'price') priceForm(r); } });
  $('#add').onclick = () => partnerForm();
};
function partnerForm(r) {
  formDrawer(r ? 'Ubah Mitra' : 'Mitra Baru', [
    { name: 'name', label: 'Nama mitra', required: true },
    { name: 'pic', label: 'Penanggung jawab', half: true }, { name: 'phone', label: 'WhatsApp', half: true },
    { name: 'email', label: 'Email', type: 'email', half: true },
    { name: 'tier', label: 'Tier', type: 'select', options: ['Silver','Gold','Platinum','Bronze'].map(x => ({ v: x, l: x })), half: true },
    { name: 'model', label: 'Model komersial', type: 'select', options: [{ v: 'reseller', l: 'Reseller (harga khusus)' }, { v: 'komisi', l: 'Komisi (pengantar)' }], half: true },
    { name: 'credit_limit', label: 'Batas kredit (Rp)', type: 'number', half: true },
    { name: 'status', label: 'Status', type: 'select', options: [{ v: 'active', l: 'Aktif' }, { v: 'suspended', l: 'Dinonaktifkan' }], half: true }
  ], r || { tier: 'Silver', model: 'reseller', status: 'active', credit_limit: 0 }, async d => {
    d.credit_limit = Number(d.credit_limit || 0);
    if (r) await api(`/api/partners/${r.id}`, { method: 'PUT', body: d }); else { d.code = 'MIT-' + String(Date.now()).slice(-4); await api('/api/partners', { method: 'POST', body: d }); }
    ok('Mitra tersimpan'); render();
  });
}
async function partnerDetail(p) {
  const orders = await api('/api/orders');
  const mine = orders.filter(o => o.partner_id === p.id);
  drawer('Mitra ' + p.code, `<div class="sect"><h4>Profil</h4><dl class="kv"><dt>Nama</dt><dd>${esc(p.name)}</dd><dt>PIC</dt><dd>${esc(p.pic)}</dd><dt>Model</dt><dd>${esc(p.model)}</dd><dt>Tier</dt><dd>${esc(p.tier)}</dd><dt>Batas kredit</dt><dd>${money(p.credit_limit)}</dd></dl></div>
    <div class="sect"><h4>Pesanan (${mine.length})</h4><div class="mini">${mine.map(o => `<div class="m"><div><b>${esc(o.code)}</b><small>${esc(o.client)} · ${dt(o.ordered_at)}</small></div><div class="r">${chip(o.status)}<b>${money(o.total)}</b></div></div>`).join('') || '<div class="empty">Belum ada pesanan.</div>'}</div></div>`,
    `<button class="btn ghost sm" onclick="U.closeDrawer()">Tutup</button>`);
}
async function priceForm(p) {
  const rows = await api('/api/partner-prices/' + p.id);
  drawer('Harga Mitra — ' + p.name, `<form class="form" id="dForm"><div class="mini">${rows.map(r => `<div class="m"><div style="flex:1"><b>${esc(r.name)}</b><small>Publik ${money(r.public_price)}</small></div><input type="number" class="inp" data-s="${r.service_id}" placeholder="${r.partner_default??r.public_price}" value="${r.price??''}" min="1" style="width:150px"></div>`).join('')}</div></form>`,
    `<button class="btn ghost sm" onclick="U.closeDrawer()">Batal</button><button class="btn gold sm" id="dSubmit">Simpan Harga</button>`);
  $('#dSubmit').onclick = async () => {
    const prices = U.$$('[data-s]').map(i => ({ service_id: Number(i.dataset.s), price: i.value===''?null:Number(i.value) }));
    await api('/api/partner-prices/' + p.id, { method: 'POST', body: { prices } }); ok('Harga mitra diperbarui'); closeDrawer();
  };
}
PAGES.vendors = async v => {
  const rows = await api('/api/vendors');
  v.innerHTML = head('Vendor & Notaris', 'Notaris adalah profesional independen, bukan pelaksana yang ditugaskan admin.', `<button class="btn gold sm" id="add">＋ Vendor</button>`) + '<div id="t"></div>';
  table($('#t'), { id: 'vd', rows, search: ['name', 'kind'],
    cols: [{ key: 'name', label: 'Nama', render: r => `<b>${esc(r.name)}</b><small>${esc(r.notes || '')}</small>` }, { key: 'kind', label: 'Jenis', render: r => `<span class="chip ${r.kind === 'notaris' ? 'gold' : 'gray'}">${esc(r.kind)}</span>` }, { key: 'phone', label: 'Kontak' }, { key: 'status', label: 'Status', render: r => chip(r.status === 'active' ? 'active_s' : 'rejected') }],
    rowActs: () => `<button class="iconbtn" data-act="edit">✎</button>`,
    onAct: (a, r) => vendorForm(r) });
  $('#add').onclick = () => vendorForm();
};
function vendorForm(r) {
  formDrawer(r ? 'Ubah Vendor' : 'Vendor Baru', [{ name: 'name', label: 'Nama', required: true }, { name: 'kind', label: 'Jenis', type: 'select', options: ['notaris', 'ekspedisi', 'konsultan', 'lainnya'].map(x => ({ v: x, l: x })), half: true }, { name: 'phone', label: 'Kontak', half: true }, { name: 'notes', label: 'Catatan', type: 'textarea' }], r || { kind: 'notaris' }, async d => {
    if (r) await api(`/api/vendors/${r.id}`, { method: 'PUT', body: d }); else await api('/api/vendors', { method: 'POST', body: d });
    ok('Vendor tersimpan'); render();
  });
}
PAGES.services = async v => {
 const rows=(await api('/api/services')).sort((a,b)=>a.sequence-b.sequence);
 const canEdit=['owner','admin'].includes(BOOT.user.role);
 const cash=n=>n==null?'Penawaran':money(n);
 v.innerHTML=head('Layanan & Harga','Harga baru berlaku untuk pesanan berikutnya. Harga jual minimum berbeda dari HPP.')+
 `${canEdit?'<details class="card" id="featured"><summary style="cursor:pointer">Atur layanan populer di beranda</summary><div id="featuredOptions"></div></details>':''}<div class="priceTools"><input class="inp" type="search" id="rateQuery" placeholder="Cari paket atau layanan" aria-label="Cari paket"><select id="rateState" class="inp" aria-label="Status paket"><option value="active">Aktif</option><option value="quote">Sesuai penawaran</option><option value="inactive">Nonaktif</option><option value="all">Semua</option></select></div><p id="rateCount" aria-live="polite"></p><div id="rates"></div>`;
 if(canEdit){
 $('#featured').insertAdjacentHTML('beforebegin','<button class="btn gold" id="newService" style="margin-bottom:14px">＋ Tambah layanan</button>');
 $('#newService').onclick=()=>formDrawer('Tambah layanan',[
  {name:'code',label:'Kode unik (huruf, angka, tanda hubung)',required:true},
  {name:'category',label:'Kategori',required:true},{name:'name',label:'Nama paket',required:true},
  {name:'description',label:'Deskripsi',type:'textarea'},
  ...[['price','Harga publik'],['minimum','Harga jual minimum'],['partner_default','Harga mitra']].map(([name,label])=>({name,label:label+' (Rp)',type:'number',required:true}))
 ],{},async data=>{
  for(const k of ['price','minimum','partner_default'])data[k]=Number(data[k]);
  await api('/api/services',{method:'POST',body:data});ok('Layanan diterbitkan');render();
 },'Terbitkan layanan');
 const box=$('#featuredOptions'),selected=(await api('/api/public/web')).featured;
 const active=rows.filter(r=>r.active);
 const choices=active.filter((r,i)=>active.findIndex(x=>x.category===r.category)===i);
 box.innerHTML='<p>Pilih enam layanan yang akan tampil di beranda.</p><div class="featureChecks">'+choices.map(r=>`<label><input type="checkbox" value="${esc(r.code)}" ${active.some(x=>x.category===r.category&&selected.includes(x.code))?'checked':''}> ${esc(r.category)}</label>`).join('')+'</div><button class="btn gold sm">Simpan pilihan</button>';
 box.querySelector('button').onclick=async()=>{
 const codes=[...box.querySelectorAll(':checked')].map(c=>c.value);
 if(codes.length!==Math.min(choices.length,6))return err('Pilih '+Math.min(choices.length,6)+' layanan. Saat ini '+codes.length+' dipilih.');
 try{await api('/api/web/featured',{method:'PUT',body:{codes}});ok('Pilihan beranda tersimpan')}catch(e){err(e)}
 };
 }
 function draw(){
  const q=$('#rateQuery').value.toLowerCase().trim(),mode=$('#rateState').value;
  const shown=rows.filter(x=>(mode==='all'||(mode==='inactive'?!x.active:x.active&&(mode!=='quote'||x.price==null)))&&[x.category,x.name,x.code].join(' ').toLowerCase().includes(q));
  $('#rateCount').textContent=new Set(shown.map(x=>x.category)).size+' layanan · '+shown.length+' paket';
  $('#rates').innerHTML=shown.map(x=>`<article class="card rate"><small>${esc(x.category)} · ${esc(x.code)}</small><h3>${esc(x.name)}</h3><p>${esc(x.rate_note)} ${x.active?'':'· Nonaktif'}</p>
  <dl>${[['Publik',cash(x.price)],['Mitra',x.price&&!x.partner_default?'Khusus mitra':cash(x.partner_default)],['Jual minimum',x.price&&!x.minimum?'Belum diisi':cash(x.minimum)],['Estimasi HPP',x.cost==null?'Belum diisi':money(x.cost)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <div class="rateBtns"><button class="btn ghost sm" data-info="${x.id}">Detail</button>${canEdit?`<button class="btn gold sm" data-price="${x.id}">Edit paket</button>`:''}</div></article>`).join('')||'Paket tidak ditemukan.';
 }
 $('#rateQuery').oninput=$('#rateState').onchange=draw;draw();
 $('#rates').onclick=e=>{
  const {price,info}=e.target.dataset;
  const x=rows.find(r=>r.id==(price||info));if(!x)return;
  if(info)return drawer(esc(x.name),`<p>${esc(x.description)}</p><h4>Persyaratan</h4>${JSON.parse(x.requirements).map(i=>`<p>${esc(i.label)}</p>`).join('')}<h4>Tahapan</h4>${JSON.parse(x.workflow).map((i,n)=>`<p>${n+1}. ${esc(i.name)}</p>`).join('')}`);
  const fields=[['price','Harga publik'],['partner_default','Harga mitra'],['minimum','Jual minimum'],['cost','Estimasi HPP'],['duration_days','Estimasi hari kerja']];
  const rActive=x.active,rCategory=x.category;formDrawer('Edit paket',[
   {name:'category',label:'Layanan',required:true},{name:'name',label:'Nama paket',required:true},
   {name:'mode',label:'Penetapan harga',type:'select',options:[{v:'fixed',l:'Nominal'},{v:'quote',l:'Sesuai penawaran'}],hint:'Nominal dalam rupiah. Mitra ≤ minimum ≤ publik. Harga khusus per mitra tetap diutamakan.'},
   ...fields.map(([name,label])=>({name,label,type:'number',min:0,half:true})),
   {name:'active',label:'Aktif',type:'select',options:[{v:1,l:'Ya'},{v:0,l:'Tidak'}],half:true},
   {name:'rate_note',label:'Keterangan harga'},{name:'description',label:'Deskripsi',type:'textarea'}
  ],{...x,mode:x.price==null?'quote':'fixed'},async data=>{
   const quote=data.mode==='quote';delete data.mode;
   for(const [k] of fields)data[k]=data[k]===''?null:Number(data[k]);
   if(quote){data.price=data.partner_default=data.minimum=null;data.rate_note='Sesuai penawaran'}
   else if(!(x.sequence===999&&data.price&&!data.partner_default&&!data.minimum)&&(!data.price||!data.partner_default||!data.minimum))throw Error('Lengkapi harga publik, mitra dan jual minimum.');
   data.active=Number(data.active);
   await api('/api/services/'+x.id,{method:'PUT',body:data});Object.assign(x,data);draw();ok('Paket disimpan');if(x.active!=rActive||x.category!==rCategory)render();
  });
  const f=$('#dForm'),mode=f.elements.mode;
  mode.onchange=()=>{
   for(const k of ['price','partner_default','minimum'])f.elements[k].disabled=mode.value==='quote';
   if(mode.value==='fixed'&&f.elements.rate_note.value==='Sesuai penawaran')f.elements.rate_note.value='Per paket';
  };mode.onchange();
 };
};
PAGES.users = async v => {
  const rows = await api('/api/users');
  v.innerHTML = head('Pengguna & Hak Akses', 'Peran menentukan menu, cakupan data, dan sensitivitas field.', `<button class="btn gold sm" id="add">＋ Pengguna</button>`) + '<div id="t"></div>';
  if(BOOT.user.role==='owner'){
    const requests=await api('/api/registrations');
    $('#t').insertAdjacentHTML('beforebegin',`<section class="card" style="margin-bottom:16px" id="pending13"><h3>Permohonan akun · ${requests.length}</h3>
    <p>Konfirmasi identitas, email dan nomor WhatsApp secara langsung sebelum menyetujui. Beri tahu pemohon setelah diproses.</p>
    ${requests.map(x=>`<div style="border-top:1px solid #dae3e8;padding:14px 0;overflow-wrap:anywhere"><b>${esc(x.name)} · ${esc(x.role)}</b><p>${esc(x.email)} · +${esc(x.phone)} · ${dt(x.created_at)}</p>
    <button class="btn gold sm" data-id="${x.id}" data-choice="approve">Setujui</button>
    <button class="btn ghost sm" data-id="${x.id}" data-choice="reject">Tolak</button></div>`).join('')}</section>`);
    $('#pending13').onclick=async e=>{
      const b=e.target.closest('[data-choice]');if(!b)return;
      const r=requests.find(x=>x.id===Number(b.dataset.id));
      if(!confirm(b.textContent+' permohonan '+r.name+' ('+r.role+')?'))return;
      b.disabled=true;
      try{await api('/api/registrations/'+r.id,{method:'POST',body:{action:b.dataset.choice}});ok('Permohonan diproses');render()}
      catch(ex){b.disabled=false;err(ex)}
    };
  }
  table($('#t'), { id: 'us', rows, search: ['name', 'email', 'role'],
    cols: [{ key: 'name', label: 'Nama', render: r => `<b>${esc(r.name)}</b><small>${esc(r.email)}</small>` }, { key: 'role', label: 'Peran', render: r => `<span class="chip ${r.role === 'owner' ? 'gold' : r.role === 'mitra' ? 'violet' : r.role === 'klien' ? 'teal' : 'blue'}">${esc(ROLE_LABEL[r.role] || r.role)}</span>` }, { key: 'active', label: 'Status', render: r => r.active ? chip('active_s') : chip('rejected') }, { key: 'created_at', label: 'Dibuat', render: r => dt(r.created_at) }],
    rowActs: r => `${BOOT.user.role==='owner'&&r.active&&r.role!=='owner'?'<button class="btn ghost sm" data-act="recover">Kode reset</button>':''}<button class="iconbtn" data-act="toggle">${r.active ? '⏻' : '↺'}</button>`,
    onAct: async (a, r) => { if(a==='recover') return recovery9(r);
    if (a === 'toggle') { await api(`/api/users/${r.id}`, { method: 'PUT', body: { active: r.active ? 0 : 1 } }); ok('Status pengguna diubah'); render(); } } });
  $('#add').onclick = async () => {
    const [clients, partners] = await Promise.all([api('/api/clients'), api('/api/partners')]);
    formDrawer('Pengguna Baru', [{ name: 'name', label: 'Nama', required: true }, { name: 'email', label: 'Email', type: 'email', required: true, half: true }, { name: 'phone', label: 'Telepon', half: true },
    { name: 'role', label: 'Peran', type: 'select', options: Object.entries(ROLE_LABEL).map(([v, l]) => ({ v, l })), half: true },
    { name: 'password', label: 'Kata sandi (min. 8)', type: 'password', required: true, half: true },
    { name: 'client_id', label: 'Klien (untuk peran klien)', type: 'select', options: [{ v: '', l: '—' }, ...clients.map(c => ({ v: c.id, l: c.name }))], half: true },
    { name: 'partner_id', label: 'Mitra (untuk peran mitra)', type: 'select', options: [{ v: '', l: '—' }, ...partners.map(p => ({ v: p.id, l: p.name }))], half: true }], { role: 'ops' }, async d => {
      await api('/api/users', { method: 'POST', body: { ...d, client_id: d.client_id || null, partner_id: d.partner_id || null } }); ok('Pengguna dibuat'); render();
    });
  };
};
PAGES.audit = async v => {
  const rows = await api('/api/audit');
  v.innerHTML = head('Audit Log', 'Catatan aktivitas penting yang tidak dapat diubah pengguna.') + '<div id="t"></div>';
  table($('#t'), { id: 'au', rows, search: ['action', 'entity', 'user', 'detail'], placeholder: 'Cari aksi, entitas, pengguna…',
    filters: [{ key: 'action', label: 'Aksi', options: [...new Set(rows.map(r => r.action))].map(a => ({ v: a, l: a })) }],
    cols: [{ key: 'at', label: 'Waktu', render: r => dtt(r.at) }, { key: 'user', label: 'Pengguna', render: r => esc(r.user || 'sistem') }, { key: 'action', label: 'Aksi', render: r => `<span class="chip ${['delete', 'void', 'denied', 'reject'].includes(r.action) ? 'red' : ['approve', 'verify', 'release'].includes(r.action) ? 'green' : 'gray'}">${esc(r.action)}</span>` }, { key: 'entity', label: 'Entitas', render: r => `${esc(r.entity)}<small>#${r.entity_id ?? '—'}</small>` }, { key: 'detail', label: 'Detail', render: r => `<small style="max-width:340px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.detail)}</small>` }] });
};
PAGES.tickets = async v => {
  const rows = await api('/api/tickets');
  v.innerHTML = head('Bantuan & Pertanyaan', 'Pertanyaan klien dan mitra tertaut pada pesanan.') + '<div id="t"></div>';
  table($('#t'), { id: 'tk', rows, search: ['subject', 'client', 'partner', 'body'],
    cols: [{ key: 'subject', label: 'Subjek', render: r => `<b>${esc(r.subject)}</b><small>${esc(r.body).slice(0, 70)}</small>` }, { key: 'client', label: 'Pengirim', render: r => esc(r.client || r.partner || '—') }, { key: 'order_code', label: 'Pesanan', render: r => esc(r.order_code || '—') }, { key: 'status', label: 'Status', render: r => chip(r.status) }, { key: 'created_at', label: 'Masuk', render: r => dt(r.created_at) }],
    rowActs: () => `<button class="iconbtn" data-act="reply">↩</button>`,
    onRow: r => U.drawer(r.subject, `<p style="color:var(--d2);font-size:13.5px">${esc(r.body)}</p>${r.reply ? `<div class="sect" style="margin-top:18px"><h4>Balasan</h4><p style="font-size:13.5px">${esc(r.reply)}</p></div>` : ''}`),
    onAct: (a, r) => formDrawer('Balas Pertanyaan', [{ name: 'reply', label: 'Balasan', type: 'textarea', required: true, rows: 5 }], { reply: r.reply }, async d => { await api(`/api/tickets/${r.id}/reply`, { method: 'POST', body: d }); ok('Balasan terkirim'); render(); }) });
};
PAGES.settings = async v => {
  const s = await api('/api/settings');
  const bl = Object.entries(s.blockers);
  v.innerHTML = head('Pengaturan & Keputusan Owner', 'Konfigurasi aman berlaku sampai keputusan disetujui.') +
    `<div id="integrations"></div><div class="card" style="margin-bottom:18px"><h3>Keputusan bisnis tertunda</h3><div class="sub">Transaksi terkait dikunci. Persetujuan memerlukan catatan keputusan.</div>
      <div class="mini">${bl.map(([id, b]) => `<div class="m"><div style="flex:1"><b>${id} — ${esc(b.title)}</b><small>${b.approved ? 'Disetujui: ' + esc(b.decision || '') : 'Konfigurasi aman: ' + esc(b.safe)}</small></div>
        <div class="r">${b.approved ? chip('paid') : chip('unpaid')}${!b.approved && BOOT.user.role === 'owner' ? `<button class="btn gold sm" data-ap="${id}">Setujui</button>` : ''}</div></div>`).join('')}</div></div>
    <div class="grid2"><div class="card"><h3>Identitas & pajak</h3><div class="sub">Perubahan hanya oleh Owner dan tercatat di audit.</div>
      <form class="form" id="dForm">
        <div class="f"><label>Nama merek</label><input class="inp" name="brand_name" value="${esc(s.settings.brand_name)}"></div>
        <div class="two"><div class="f"><label>WhatsApp</label><input class="inp" name="brand_phone" value="${esc(s.settings.brand_phone)}"></div><div class="f"><label>Email</label><input class="inp" name="brand_email" value="${esc(s.settings.brand_email)}"></div></div>
        <div class="f"><label>Alamat</label><textarea class="inp" name="brand_address" rows="2">${esc(s.settings.brand_address)}</textarea></div>
        <div class="two"><div class="f"><label>Mode pajak</label><select class="inp" name="tax_mode"><option value="NON_PKP" ${s.settings.tax_mode === 'NON_PKP' ? 'selected' : ''}>NON_PKP</option><option value="PKP_INKLUSIF" ${s.settings.tax_mode === 'PKP_INKLUSIF' ? 'selected' : ''}>PKP_INKLUSIF</option><option value="PKP_EKSKLUSIF" ${s.settings.tax_mode === 'PKP_EKSKLUSIF' ? 'selected' : ''}>PKP_EKSKLUSIF</option></select><span class="hint">Aktif hanya setelah T5.19 disetujui.</span></div>
        <div class="f"><label>Tarif PPN</label><input class="inp" name="tax_rate" value="${esc(s.settings.tax_rate)}" step="0.01"></div></div>
        <div class="f"><label>Persentase DP default</label><input class="inp" name="dp_percent" type="number" value="${esc(s.settings.dp_percent)}"></div>
      </form>${BOOT.user.role === 'owner' ? '<button class="btn gold sm" id="save" style="margin-top:14px">Simpan Pengaturan</button>' : ''}</div>
      <div class="card"><h3>Status sistem</h3><div class="sub">Konfigurasi aktif saat ini</div>
        <dl class="kv"><dt>Mode pajak</dt><dd>${esc(s.tax.mode)}</dd><dt>PPN aktif</dt><dd>${s.tax.active ? chip('paid') : chip('unpaid')}</dd><dt>Tarif</dt><dd>${(s.tax.rate * 100).toFixed(0)}%</dd><dt>Periode terkunci</dt><dd>${s.periods.filter(p => p.locked).map(p => p.month).join(', ') || '—'}</dd></dl>
        <div class="banner" style="margin-top:16px"><span>⚠</span><div><b>Batas kewenangan</b>Notaris dicatat sebagai profesional independen. Sistem tidak menyediakan aksi yang mengesankan Praktisi Izin Hukum menerbitkan akta atau keputusan instansi.</div></div></div></div>`;
  await integrations($('#integrations'));
  if ($('#save')) $('#save').onclick = async () => { const d = readForm($('#view')); await api('/api/settings', { method: 'POST', body: { settings: d } }); ok('Pengaturan disimpan'); BOOT = await api('/api/bootstrap'); render(); };
  U.$$('[data-ap]').forEach(b => b.onclick = () => formDrawer('Setujui Keputusan ' + b.dataset.ap, [
    { name: 'decision', label: 'Catatan keputusan', type: 'textarea', required: true, rows: 4, hint: 'Contoh: Opsi A+ — tampilan inklusif, pembukuan DPP; mode awal NON_PKP.' },
    ...(b.dataset.ap === 'T5.19' ? [{ name: 'tax_mode', label: 'Mode pajak yang berlaku', type: 'select', options: [{ v: 'NON_PKP', l: 'NON_PKP (belum PKP)' }, { v: 'PKP_INKLUSIF', l: 'PKP inklusif' }, { v: 'PKP_EKSKLUSIF', l: 'PKP eksklusif' }] }] : [])
  ], { tax_mode: 'NON_PKP' }, async d => { await api(`/api/blockers/${b.dataset.ap}/approve`, { method: 'POST', body: d }); ok('Keputusan disetujui & dicatat'); BOOT = await api('/api/bootstrap'); render(); }, 'Setujui'));
};

/* ============ CLIENT PORTAL ============ */
PAGES['c-home'] = async v => {
  const d = await api('/api/portal/client/home');
  const active = d.orders.filter(o => ['confirmed', 'in_progress', 'on_hold'].includes(o.status));
  const expiring=d.docs.filter(x=>x.expires_at && Date.parse(x.expires_at)<=Date.now()+30*86400000);
  v.innerHTML = head(`Halo, ${esc(d.client.name.split(' ')[0])}`, 'Pantau pesanan, dokumen, dan tagihan Anda.',
    `<a class="btn gold sm" target="_blank" rel="noopener" href="https://wa.me/${BOOT.settings.phone}?text=${encodeURIComponent('Halo Praktisi Izin Hukum, saya ' + d.client.name + ' ingin bertanya tentang pesanan saya.')}">Chat WhatsApp</a>`) +
    `${expiring.length?'<div class="banner">Periksa masa berlaku dokumen (jatuh tempo ≤ 30 hari atau sudah lewat) · '+expiring.map(x=>esc(x.title)+" "+esc(x.expires_at)).join(", ")+"</div>":""}<div class="kpis"><div class="kpi gold"><small>Pesanan aktif</small><b>${active.length}</b><span>dari ${d.orders.length} total</span></div>
      <div class="kpi green"><small>Dokumen tersedia</small><b>${d.docs.length}</b><span>siap diunduh</span></div>
      <div class="kpi red"><small>Sisa tagihan</small><b>${money(d.due)}</b><span>belum dibayar</span></div>
      <div class="kpi blue"><small>Sudah dibayar</small><b>${money(d.paid)}</b><span>terverifikasi</span></div></div>
    <div class="grid2"><div class="card"><h3>Pesanan berjalan</h3><div class="sub">Progres dihitung dari tahap yang selesai</div>
      ${active.length ? active.map(o => { const p = Math.round(o.items.reduce((a, i) => a + i.progress, 0) / o.items.length);
      return `<div style="margin-bottom:18px"><div style="display:flex;gap:9px;align-items:center;margin-bottom:7px"><b>${esc(o.code)}</b>${chip(o.status)}<button class="iconbtn" style="margin-left:auto" data-o="${o.id}">→</button></div>
        <small style="color:var(--d3)">${o.items.map(i => esc(i.name)).join(' · ')}</small>${progress(p)}<small style="color:var(--d3);font-size:11px">${p}% selesai</small></div>`; }).join('') : '<div class="empty"><b>Tidak ada pesanan aktif</b>Semua pesanan Anda telah selesai.</div>'}</div>
      <div class="card"><h3>Badan hukum Anda</h3><div class="sub">Terdaftar pada akun ini</div>
        <div class="mini">${d.entities.map(e => `<div class="m"><div><b>${esc(e.name)}</b><small>${esc(e.kind)} · NIB ${esc(e.nib || '—')}</small></div><div class="r">${chip(e.status === 'aktif' ? 'active_s' : 'pending')}</div></div>`).join('') || '<div class="empty">Belum ada badan hukum.</div>'}</div></div></div>
    <div class="card"><h3>Dokumen terbaru</h3><div class="sub">Tersimpan permanen dan dapat diunduh kapan saja</div>
      <div class="docgrid">${d.docs.slice(0, 6).map(x => `<div class="doc" data-d="${x.id}"><div class="ic">PDF</div><b>${esc(x.title)}</b><small>${esc(x.category)} · ${dt(x.issued_at)}</small><div class="f"><span class="chip green">Tersedia</span></div></div>`).join('') || '<div class="empty">Belum ada dokumen dirilis.</div>'}</div></div>`;
  U.$$('[data-o]').forEach(b => b.onclick = () => go('c-orders', b.dataset.o));
  U.$$('[data-d]').forEach(b => b.onclick = () => window.open('/api/documents/' + b.dataset.d + '/preview', '_blank'));
};
PAGES['c-orders'] = async (v, id) => {
  if (id) {
    const d = await api('/api/portal/client/orders/' + id); const o = d.order;
    v.innerHTML = head(o.code, o.items.map(i => i.name).join(' · '), `<button class="btn ghost sm" id="back">← Kembali</button>`) +
      `<div class="grid2"><div class="card"><h3>Linimasa pengerjaan</h3><div class="sub">Hanya tahap yang dapat kami sampaikan kepada Anda</div>
        ${o.items.map(it => `<div style="margin-bottom:20px"><b style="font-size:13.5px">${esc(it.name)}</b>${progress(it.progress)}
        <div class="stepper" style="margin-top:14px">${it.stages.map(s => `<div class="st ${s.status}"><div class="b">${s.status === 'done' ? '✓' : ''}</div><div class="c"><b>${esc(s.name)}</b><small>${s.done_at ? dt(s.done_at) : s.status === 'waiting' ? 'Menunggu pihak berwenang' : s.status === 'active' ? 'Sedang dikerjakan' : 'Menunggu'}</small>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}</div></div>`).join('')}</div></div>`).join('')}</div>
        <div class="card"><h3>Dokumen pesanan ini</h3><div class="sub">Hanya dokumen yang telah dirilis</div>
        <div class="mini">${d.documents.map(x => `<div class="m"><div><b>${esc(x.title)}</b><small>${esc(x.category)}</small></div><div class="r"><a class="iconbtn" href="/api/documents/${x.id}/download">↓</a></div></div>`).join('') || '<div class="empty">Belum ada dokumen.</div>'}</div></div></div>`;
    v.querySelector('.acts').insertAdjacentHTML('beforeend','<button class="btn gold sm" id="supply">Unggah persyaratan</button>');
    $('#supply').onclick=()=>uploadMany(o,render,true);
    $('#back').onclick = () => go('c-orders');
    return;
  }
  const d = await api('/api/portal/client/home');
  v.innerHTML = head('Pesanan Saya', 'Seluruh riwayat layanan pada akun ini.') + '<div id="t"></div>';
  table($('#t'), { id: 'co', rows: d.orders, search: ['code', 'status'],
    cols: [{ key: 'code', label: 'Nomor', render: r => `<b>${esc(r.code)}</b><small>${dt(r.ordered_at)}</small>` }, { key: 'items', label: 'Layanan', render: r => r.items.map(i => esc(i.name)).join('<br>') }, { key: 'total', label: 'Nilai', num: true, render: r => money(r.total) }, { key: 'status', label: 'Status', render: r => chip(r.status) }, { key: 'due_at', label: 'Target', render: r => dt(r.due_at) }],
    onRow: r => go('c-orders', r.id) });
};
PAGES['c-documents'] = PAGES['m-documents'] = async v => {
  const partner=BOOT.user.role==='mitra';
  const rows=await api('/api/portal/'+(partner?'partner':'client')+'/documents');
  v.innerHTML=head('Pusat Dokumen','Setiap folder memuat berkas yang sudah dirilis untuk Anda dalam satu pesanan.')+'<div id="folders"></div>';
  mountFolders($('#folders'),rows);
};
PAGES['c-billing'] = async v => {
  const d = await api('/api/portal/client/billing');
  v.innerHTML = head('Tagihan & Pembayaran', 'Invoice, termin, dan kuitansi digital.') +
    billingView(d.invoices) + `    <div class="grid2"><div class="card"><h3>Riwayat pembayaran</h3><div class="sub">Kuitansi tersedia setelah verifikasi</div>
      <div class="mini">${d.payments.map(p => `<div class="m"><div><b>${esc(p.code)}</b><small>${dt(p.paid_at)} · ${esc(p.method)}</small></div><div class="r">${chip(p.status)}<b>${money(p.amount)}</b>${p.status === 'verified' ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="/api/payments/${p.id}/receipt">Kuitansi PDF ↗</a>` : ''}</div></div>`).join('') || '<div class="empty">Belum ada pembayaran.</div>'}</div></div>
      <div class="card"><h3>Konfirmasi pembayaran</h3><div class="sub">Unggah bukti transfer untuk diverifikasi</div><button class="btn gold sm" id="up">＋ Unggah bukti bayar</button>
        ${BOOT.gateway==='live'?'':'<div class="banner">Untuk simulasi, jangan transfer dana nyata.</div>'}</div></div>`;
  payButtons(v);
  $('#up').onclick = () => formDrawer('Konfirmasi Pembayaran', [{ name: 'amount', label: 'Jumlah (Rp)', type: 'number', required: true, half: true }, { name: 'paid_at', label: 'Tanggal transfer', type: 'date', required: true, half: true }, { name: 'account', label: 'Rekening tujuan', half: true }, { name: 'method', label: 'Metode', type: 'select', options: [{ v: 'transfer', l: 'Transfer' }, { v: 'qris', l: 'QRIS' }, { v: 'tunai', l: 'Tunai' }], half: true }, { name: 'note', label: 'Catatan', type: 'textarea', rows: 2 }, { name: 'proof', label: 'Bukti transfer', type: 'file', required: true }], { paid_at: new Date().toISOString().slice(0, 10), method: 'transfer' }, async dd => {
    const fd = new FormData(); ['amount', 'paid_at', 'account', 'method', 'note'].forEach(k => fd.append(k, dd[k])); fd.append('proof', dd.proof);
    await api('/api/payments', { method: 'POST', body: fd }); ok('Bukti terkirim, menunggu verifikasi'); render();
  }, 'Kirim');
};
PAGES['c-help'] = async v => {
  const d = await api('/api/portal/client/home');
  v.innerHTML = head('Bantuan & Komunikasi', 'Ajukan pertanyaan; tim kami menindaklanjuti.') +
    `<div class="grid2"><div class="card"><h3>Pertanyaan saya</h3><div class="sub">Tertaut pada pesanan Anda</div>
      <div class="mini">${d.tickets.map(t => `<div class="m"><div style="flex:1"><b>${esc(t.subject)}</b><small>${esc(t.body)}</small>${t.reply ? `<div class="note" style="margin-top:6px;font-size:12px;color:var(--d2)">${esc(t.reply)}</div>` : ''}</div><div class="r">${chip(t.status)}</div></div>`).join('') || '<div class="empty">Belum ada pertanyaan.</div>'}</div>
      <button class="btn gold sm" id="ask" style="margin-top:14px">＋ Ajukan pertanyaan</button></div>
      <div class="card"><h3>Kontak cepat</h3><div class="sub">WhatsApp tetap kanal utama</div>
        <a class="btn gold full" target="_blank" rel="noopener" href="https://wa.me/${BOOT.settings.phone}?text=${encodeURIComponent('Halo Praktisi Izin Hukum, saya ' + d.client.name + '.')}">Chat WhatsApp</a>
        <div class="banner" style="margin-top:16px"><span>ℹ</span><div><b>Estimasi waktu</b>Dihitung sejak data lengkap, dalam hari kerja, dan bergantung pada jadwal notaris serta sistem instansi berwenang.</div></div></div></div>`;
  $('#ask').onclick = () => formDrawer('Ajukan Pertanyaan', [{ name: 'subject', label: 'Subjek', required: true }, { name: 'order_id', label: 'Pesanan terkait', type: 'select', options: [{ v: '', l: '— umum —' }, ...d.orders.map(o => ({ v: o.id, l: o.code }))] }, { name: 'body', label: 'Pertanyaan', type: 'textarea', required: true, rows: 4 }], {}, async dd => {
    await api('/api/portal/tickets', { method: 'POST', body: { ...dd, order_id: dd.order_id || null } }); ok('Pertanyaan terkirim'); render();
  });
};

/* ============ MITRA PORTAL ============ */
function partnerTable(orders){return {rows: orders.map(o=>({...o,month:o.ordered_at?.slice(0,7)})),
    filters:[{key:'status',label:'Status',options:Object.entries({draft:'Draf',confirmed:'Dikonfirmasi',in_progress:'Diproses',completed:'Selesai',on_hold:'Ditunda',cancelled:'Dibatalkan'}).map(([v,l])=>({v,l}))},
    {key:'month',label:'Bulan',options:[...new Set(orders.map(o=>o.ordered_at?.slice(0,7)).filter(Boolean))].sort().reverse().map(v=>({v,l:v}))}], };}
PAGES['m-home'] = async v => {
  const d = await api('/api/portal/partner/home');
  v.innerHTML = head(`${esc(d.partner.name)}`, `Kode mitra ${d.partner.code} · model ${d.partner.model} · tier ${d.partner.tier}`,
    `<button class="btn gold sm" id="new">＋ Ajukan Pesanan</button>`) +
    `<div class="kpis"><div class="kpi gold"><small>Total pesanan</small><b>${d.orders.length}</b><span>${d.active} aktif · ${d.done} selesai</span></div>
      <div class="kpi blue"><small>Nilai transaksi</small><b>${money(d.value)}</b><span>seluruh pesanan</span></div>
      <div class="kpi red"><small>Tagihan belum lunas</small><b>${money(d.due)}</b><span>kepada Praktisi Izin Hukum</span></div>
      <div class="kpi green"><small>Sudah dibayar</small><b>${money(d.paid)}</b><span>terverifikasi</span></div>
      ${d.partner.credit_limit ? `<div class="kpi violet"><small>Sisa kredit</small><b>${money(Math.max(0, d.partner.credit_limit - d.creditUsed))}</b><span>dari ${money(d.partner.credit_limit)}</span></div>` : ''}</div>
    ${limitView(d)}<details class="card" style="margin-bottom:16px"><summary style="cursor:pointer">Pelanggan · ${new Set(d.orders.map(o=>o.client_id)).size}</summary><div class="mini">${[...new Map(d.orders.map(o=>[o.client_id,o.client]))].map(([id,name])=>{const orders=d.orders.filter(o=>o.client_id===id);return `<div class="m"><div><b>${esc(name)}</b><small>${orders.length} pesanan · ${orders.filter(o=>o.status==='completed').length} selesai</small></div><a class="btn ghost sm" href="#/mitra/orders/${orders[0].id}">Terbaru</a></div>`;}).join('')}</div></details><div class="card"><h3>Pesanan terbaru</h3><div class="sub">Hanya pesanan yang Anda daftarkan</div><div id="t"></div></div>`;
  table($('#t'), { id: 'mo', ...partnerTable(d.orders), search: ['code', 'client'],
    cols: [{ key: 'code', label: 'Nomor', render: r => `<b>${esc(r.code)}</b><small>${dt(r.ordered_at)}</small>` }, { key: 'client', label: 'Pelanggan', render: r => esc(r.client) }, { key: 'total', label: 'Harga mitra', num: true, render: r => money(r.total) }, { key: 'status', label: 'Status', render: r => chip(r.status) }],
    onRow: r => go('m-orders', r.id) });
  $('#new').onclick = () => go('m-submit');
};
PAGES['m-catalog'] = async v => {
  const rows = await api('/api/portal/partner/catalog');
  v.innerHTML = head('Katalog Harga Mitra', 'Harga khusus Anda. Biaya internal Praktisi Izin Hukum tidak ditampilkan.') +
    `<input class="inp catalogSearch" id="partnerQ" type="search" placeholder="Cari layanan atau paket" aria-label="Cari paket"><div class="svc-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">
      ${rows.map(s => `<div class="card"><span class="chip gray">${esc(s.category)}</span><h3 style="margin-top:10px">${esc(s.name)}</h3>
        <p style="font-size:13px;color:var(--d2);margin:8px 0 14px">${esc(s.description)}</p>
        <div style="display:flex;align-items:flex-end;gap:12px"><div><small style="color:var(--d3);font-size:11px">HARGA MITRA</small><b style="display:block;font-size:21px;color:var(--gold)">${s.partner_price==null?'Sesuai penawaran':money(s.partner_price)}</b></div>
        ${s.partner_price < s.public_price ? `<div style="margin-left:auto;text-align:right"><small style="color:var(--d3);font-size:11px">Publik</small><div style="text-decoration:line-through;color:var(--d3);font-size:13px">${money(s.public_price)}</div></div>` : ''}</div>
        <p class="floor">${esc(s.rate_note)}${s.minimum?' · Jual minimum '+money(s.minimum):''}</p><div class="partnerAction"><span class="pill">${s.duration_days?esc(s.duration_days)+' hari kerja':'Waktu sesuai konsultasi'}</span>${s.partner_price==null?`<a class="btn gold sm" href="https://wa.me/${BOOT.settings.phone}?text=${encodeURIComponent('Saya mitra PIH, mohon penawaran '+s.name)}">Minta penawaran</a>`:`<button class="btn gold sm" data-s="${s.id}">Ajukan</button>`}</div></div>`).join('')}</div>`;
  $('#partnerQ').oninput=e=>U.$$('.svc-grid .card').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.toLowerCase().trim()));
  U.$$('[data-s]').forEach(b => b.onclick = () => go('m-submit', b.dataset.s));
};
PAGES['m-submit'] = async (v, pre) => {
  const cat = (await api('/api/portal/partner/catalog')).filter(x=>x.partner_price!=null);
  v.innerHTML = head('Ajukan Pesanan Pelanggan', 'Data pelanggan terhubung ke basis data utama dengan sumber mitra Anda.') +
    `<div class="card" style="max-width:680px"><form class="form" id="dForm">
      <div class="f"><label>Layanan *</label><select name="service_id" class="inp" required>${cat.map(s => `<option value="${s.id}" ${pre == s.id ? 'selected' : ''}>${esc(s.name)} — ${s.partner_price==null?'Sesuai penawaran':money(s.partner_price)}</option>`).join('')}</select></div>
      <div class="two"><div class="f"><label>Nama pelanggan *</label><input class="inp" name="client_name" required></div><div class="f"><label>WhatsApp *</label><input class="inp" name="client_phone" required placeholder="628xxxxxxxxxx"></div></div>
      <div class="two"><div class="f"><label>Email</label><input class="inp" name="client_email" type="email"></div><div class="f"><label>Alamat</label><input class="inp" name="client_address"></div></div>
      <div class="f"><label>Catatan untuk tim</label><textarea class="inp" name="notes" rows="3"></textarea></div>
      <div class="banner"><span>ℹ</span><div><b>Kelengkapan data</b>Setelah pesanan diterima, tim mengirim checklist persyaratan. Estimasi waktu mulai dihitung sejak data lengkap.</div></div>
    </form><button class="btn gold" id="send" style="margin-top:16px">Kirim Pesanan</button></div>`;
  $('#send').onclick = async () => {
    if (!validForm($('#view'))) return;
    const d = readForm($('#view'));
    try { const r = await api('/api/portal/partner/orders', { method: 'POST', body: { ...d, service_id: Number(d.service_id) } });
      ok('Pesanan ' + r.code + ' terkirim' + (r.merged ? ' — pelanggan sudah ada di basis data' : '')); go('m-orders', r.id); } catch (e) { err(e); }
  };
};
PAGES['m-orders'] = async (v, id) => {
  if (id) {
    const d = await api('/api/portal/partner/orders/' + id); const o = d.order;
    v.innerHTML = head(o.code, esc(o.client), `<button class="btn ghost sm" id="back">← Kembali</button>`) +
      `<div class="grid2"><div class="card"><h3>Progres pengerjaan</h3><div class="sub">Status pekerjaan pelanggan Anda</div>
        ${o.items.map(it => `<div style="margin-bottom:18px"><b style="font-size:13.5px">${esc(it.name)}</b>${progress(it.progress)}
        <div class="stepper" style="margin-top:12px">${it.stages.map(s => `<div class="st ${s.status}"><div class="b">${s.status === 'done' ? '✓' : ''}</div><div class="c"><b>${esc(s.name)}</b><small>${s.done_at ? dt(s.done_at) : s.status === 'active' ? 'Sedang dikerjakan' : 'Menunggu'}</small></div></div>`).join('')}</div></div>`).join('')}</div>
        <div class="card"><h3>Dokumen tersedia</h3><div class="sub">Dirilis untuk mitra</div>
        <div class="mini">${d.documents.map(x => `<div class="m"><div><b>${esc(x.title)}</b><small>${esc(x.category)}</small></div><div class="r"><a class="iconbtn" href="/api/documents/${x.id}/download">↓</a></div></div>`).join('') || '<div class="empty">Belum ada dokumen dirilis.</div>'}</div></div></div>`;
    v.querySelector('.acts').insertAdjacentHTML('beforeend','<button class="btn gold sm" id="supply">Unggah persyaratan</button>');
    $('#supply').onclick=()=>uploadMany(o,render,true);
    $('#back').onclick = () => go('m-orders'); return;
  }
  const d = await api('/api/portal/partner/home');
  v.innerHTML = head('Pesanan Mitra', 'Seluruh pesanan yang Anda ajukan.', `<button class="btn gold sm" id="new">＋ Ajukan</button>`) + '<div id="t"></div>';
  table($('#t'), { id: 'mo2', ...partnerTable(d.orders), search: ['code', 'client'],
    cols: [{ key: 'code', label: 'Nomor', render: r => `<b>${esc(r.code)}</b><small>${dt(r.ordered_at)}</small>` }, { key: 'client', label: 'Pelanggan' }, { key: 'total', label: 'Harga mitra', num: true, render: r => money(r.total) }, { key: 'status', label: 'Status', render: r => chip(r.status) }, { key: 'due_at', label: 'Target', render: r => dt(r.due_at) }],
    onRow: r => go('m-orders', r.id) });
  $('#new').onclick = () => go('m-submit');
};
PAGES['m-billing'] = async v => {
  const d = await api('/api/portal/partner/billing');
  v.innerHTML = head('Tagihan & Pembayaran', 'Invoice ditujukan kepada mitra untuk model reseller.') +
    billingView(d.invoices) + `    <div class="grid2"><div class="card"><h3>Riwayat pembayaran</h3><div class="sub">Kuitansi setelah verifikasi</div>
      <div class="mini">${d.payments.map(p => `<div class="m"><div><b>${esc(p.code)}</b><small>${dt(p.paid_at)}</small></div><div class="r">${chip(p.status)}<b>${money(p.amount)}</b>${p.status === 'verified' ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="/api/payments/${p.id}/receipt">Kuitansi PDF ↗</a>` : ''}</div></div>`).join('') || '<div class="empty">Belum ada pembayaran.</div>'}</div></div>
      <div class="card"><h3>Konfirmasi pembayaran</h3><div class="sub">Unggah bukti transfer</div><button class="btn gold sm" id="up">＋ Unggah bukti</button></div></div>`;
  payButtons(v);
  $('#up').onclick = () => formDrawer('Konfirmasi Pembayaran Mitra', [{ name: 'amount', label: 'Jumlah (Rp)', type: 'number', required: true, half: true }, { name: 'paid_at', label: 'Tanggal', type: 'date', required: true, half: true }, { name: 'account', label: 'Rekening tujuan' }, { name: 'note', label: 'Catatan', type: 'textarea', rows: 2 }, { name: 'proof', label: 'Bukti', type: 'file', required: true }], { paid_at: new Date().toISOString().slice(0, 10) }, async dd => {
    const fd = new FormData(); ['amount', 'paid_at', 'account', 'note'].forEach(k => fd.append(k, dd[k])); fd.append('method', 'transfer'); fd.append('proof', dd.proof);
    await api('/api/payments', { method: 'POST', body: fd }); ok('Bukti terkirim'); render();
  }, 'Kirim');
};
PAGES['m-help'] = async v => {
  v.innerHTML = head('Bantuan Mitra', 'Hubungi tim Praktisi Izin Hukum.') +
    `<div class="card" style="max-width:620px"><h3>Ajukan pertanyaan</h3><div class="sub">Tim kami menindaklanjuti melalui portal dan WhatsApp</div>
      <button class="btn gold sm" id="ask">＋ Pertanyaan baru</button>
      <a class="btn ghost sm" style="margin-left:8px" target="_blank" rel="noopener" href="https://wa.me/${BOOT.settings.phone}">Chat WhatsApp</a></div>`;
  $('#ask').onclick = () => formDrawer('Pertanyaan Mitra', [{ name: 'subject', label: 'Subjek', required: true }, { name: 'body', label: 'Pertanyaan', type: 'textarea', required: true, rows: 4 }], {}, async d => { await api('/api/portal/tickets', { method: 'POST', body: d }); ok('Terkirim'); render(); });
};

/* ============ shell ============ */
function palette() {
  const items = BOOT.menus.map(m => ({ label: MENU[m][1], hint: MENU[m][2], fn: () => go(m) }));
  if (['owner', 'admin', 'ops'].includes(BOOT.user.role)) items.push({ label: '＋ Pesanan Baru', hint: 'Aksi', fn: () => orderForm() }, { label: '＋ Lead Baru', hint: 'Aksi', fn: () => go('leads') });
  const p = $('#palette'), inp = $('#palInput'), list = $('#palList');
  let idx = 0, filtered = items;
  function draw() { list.innerHTML = filtered.map((x, i) => `<div class="pal-item ${i === idx ? 'on' : ''}" data-i="${i}">${esc(x.label)}<small>${esc(x.hint)}</small></div>`).join('') || '<div class="empty">Tidak ditemukan</div>'; }
  inp.value = ''; filtered = items; idx = 0; draw(); p.hidden = false; inp.focus();
  inp.oninput = () => { const q = inp.value.toLowerCase(); filtered = items.filter(x => x.label.toLowerCase().includes(q)); idx = 0; draw(); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') { idx = Math.min(filtered.length - 1, idx + 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); draw(); e.preventDefault(); }
    if (e.key === 'Enter' && filtered[idx]) { p.hidden = true; filtered[idx].fn(); }
  };
  list.onclick = e => { const it = e.target.closest('[data-i]'); if (!it) return; p.hidden = true; filtered[Number(it.dataset.i)].fn(); };
  p.onclick = e => { if (e.target === p) p.hidden = true; };
}
$('#searchBtn').onclick = palette;
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } });
$('#sideToggle').onclick = () => $('#side').classList.toggle('open');
$('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST', body: {} }); location.href = '/login'; };
$('#bell').onclick = async () => {
  BOOT=await api('/api/bootstrap');
  const n = BOOT.notifications;
  U.drawer('Notifikasi', `<div class="mini">${n.map(x => `<div class="m"><div><b>${esc(x.title)}</b><small>${esc(x.body)} · ${dtt(x.at)}</small></div>${/^#\/(admin|mitra|klien)\//.test(x.link)?`<a class="btn ghost sm" data-alert href="${esc(x.link)}">Buka</a>`:''}</div>`).join('') || '<div class="empty">Belum ada notifikasi.</div>'}</div>`, `<button class="btn ghost sm" onclick="U.closeDrawer()">Tutup</button>`);
  U.$$('[data-alert]').forEach(a=>a.onclick=()=>closeDrawer());
  await api('/api/notifications/read', { method: 'POST', body: {} }); $('#bellDot').hidden = true;
};
window.addEventListener('hashchange', render);

window.addEventListener('DOMContentLoaded',async function init() {
  try {
    if(/^#\/klien\/documents\/\d+$/.test(location.hash)) sessionStorage.setItem('verify',location.hash);
    BOOT = await api('/api/bootstrap');
    sessionStorage.removeItem('verify');
    $('#boot').remove(); $('#shell').hidden = false;
    $('#sideRole').textContent = ROLE_LABEL[BOOT.user.role];
    $('#whoName').textContent = BOOT.user.name; $('#whoMail').textContent = BOOT.user.email;
    $('#avatar').textContent = initials(BOOT.user.name);
    $('#waBtn').href = `https://wa.me/${BOOT.settings.phone}`;
    $('#bellDot').hidden = !BOOT.unread;
    if (!location.hash) go(BOOT.menus[0]); else render();
  } catch (e) { location.href = '/login'; }
});
