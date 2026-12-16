'use strict';
const U = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => 'Rp' + Number(n || 0).toLocaleString('id-ID');
  const short = n => { n = Number(n || 0); if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(1) + 'M'; if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'jt'; if (Math.abs(n) >= 1e3) return Math.round(n / 1e3) + 'rb'; return String(n); };
  const dt = s => s ? new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const dtt = s => s ? new Date(s).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

  async function api(path, opts = {}) {
    const o = { headers: {}, ...opts };
    if (o.body && !(o.body instanceof FormData)) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
    const r = await fetch(path, o);
    if (r.status === 401) { location.href = '/login'; throw new Error('Sesi berakhir'); }
    const ct = r.headers.get('content-type') || '';
    const d = ct.includes('json') ? await r.json() : await r.text();
    if (!r.ok) { const e = new Error(d.error || 'Permintaan gagal'); e.status = r.status; e.blocker = d.blocker; throw e; }
    return d;
  }
  function toast(msg, type = '', action) {
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `<span>${esc(msg)}</span>`;
    if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = () => { action.fn(); el.remove(); }; el.appendChild(b); }
    $('#toasts').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(30px)'; el.style.transition = '.3s'; setTimeout(() => el.remove(), 320); }, action ? 7000 : 4200);
  }
  const ok = m => toast(m, 'ok'), err = e => toast(e.message || e, 'err'), warn = m => toast(m, 'warn');

  function drawer(title, body, foot) {
    $('#drawerTitle').textContent = title;
    $('#drawerBody').innerHTML = body;
    $('#drawerFoot').innerHTML = foot || '';
    $('#drawer').hidden = false; $('#scrim').hidden = false;
    return $('#drawerBody');
  }
  function closeDrawer() { $('#drawerBody').querySelectorAll('input[type=password],input[aria-label="Kode sekali pakai"]').forEach(i=>i.value=''); $('#drawer').hidden = true; $('#scrim').hidden = true; }
  $('#drawerX').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); $('#palette').hidden = true; } });

  function field(f, v) {
    const val = v ?? f.value ?? '';
    const common = `name="${f.name}" class="inp" ${f.required ? 'required' : ''}`;
    let ctl;
    if (f.type === 'select') ctl = `<select ${common}>${(f.options || []).map(o => `<option value="${esc(o.v)}" ${String(o.v) === String(val) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea ${common} rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea>`;
    else if (f.type === 'file') ctl = `<input type="file" name="${f.name}" class="inp" accept="${f.accept || '.pdf,.png,.jpg,.jpeg'}" ${f.required ? 'required' : ''}>`;
    else ctl = `<input type="${f.type || 'text'}" ${common} value="${esc(val)}" placeholder="${esc(f.ph || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''}>`;
    return `<div class="f" ${f.half ? 'style="grid-column:span 1"' : ''}><label>${esc(f.label)}${f.required ? ' *' : ''}</label>${ctl}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
  }
  function form(fields, values = {}) {
    let html = '<form class="form" id="dForm">';
    let buf = [];
    for (const f of fields) {
      if (f.half) { buf.push(f); if (buf.length === 2) { html += `<div class="two">${buf.map(x => field(x, values[x.name])).join('')}</div>`; buf = []; } }
      else { if (buf.length) { html += `<div class="two">${buf.map(x => field(x, values[x.name])).join('')}</div>`; buf = []; } html += field(f, values[f.name]); }
    }
    if (buf.length) html += `<div class="two">${buf.map(x => field(x, values[x.name])).join('')}</div>`;
    return html + '</form>';
  }
  function readForm(root = $('#drawerBody')) {
    const f = root.querySelector('#dForm') || root.querySelector('form');
    const fd = new FormData(f), o = {};
    for (const [k, v] of fd.entries()) o[k] = v instanceof File ? v : (typeof v === 'string' ? v.trim() : v);
    return o;
  }
  function validForm(root = $('#drawerBody')) { const f = root.querySelector('form'); return f ? f.reportValidity() : true; }

  function formDrawer(title, fields, values, onSubmit, submitLabel = 'Simpan') {
    drawer(title, form(fields, values), `<button class="btn ghost sm" data-close>Batal</button><button class="btn gold sm" id="dSubmit">${submitLabel}</button>`);
    $('#drawerFoot').querySelector('[data-close]').onclick = closeDrawer;
    $('#dSubmit').onclick = async () => {
      if (!validForm()) return;
      const b = $('#dSubmit'); b.disabled = true; b.textContent = 'Menyimpan…';
      try { await onSubmit(readForm()); closeDrawer(); } catch (e) { err(e); b.disabled = false; b.textContent = submitLabel; }
    };
  }

  const STATUS = {
    draft: ['gray', 'Draft'], confirmed: ['blue', 'Dikonfirmasi'], in_progress: ['gold', 'Diproses'],
    on_hold: ['amber', 'Tertunda'], completed: ['green', 'Selesai'], cancelled: ['red', 'Dibatalkan'],
    pending: ['gray', 'Menunggu'], active: ['gold', 'Berjalan'], waiting: ['amber', 'Menunggu pihak ketiga'],
    revision: ['red', 'Perlu revisi'], done: ['green', 'Selesai'],
    issued: ['blue', 'Terbit'], partial: ['amber', 'Sebagian'], paid: ['green', 'Lunas'], void: ['red', 'Dibatalkan'],
    verified: ['green', 'Terverifikasi'], rejected: ['red', 'Ditolak'],
    released: ['green', 'Dirilis'], review: ['amber', 'Diperiksa'], archived: ['gray', 'Arsip'],
    lead_baru: ['gray', 'Lead baru'], dihubungi: ['blue', 'Dihubungi'], konsultasi: ['violet', 'Konsultasi'],
    penawaran: ['teal', 'Penawaran'], negosiasi: ['amber', 'Negosiasi'], closing: ['green', 'Closing'], tidak_jadi: ['red', 'Tidak jadi'],
    open: ['amber', 'Terbuka'], answered: ['green', 'Dijawab'], active_s: ['green', 'Aktif'],
    hpp: ['violet', 'HPP'], opex: ['teal', 'Operasional'], unpaid: ['amber', 'Belum dibayar']
  };
  const chip = s => { const c = STATUS[s] || ['gray', s || '—']; return `<span class="chip ${c[0]}">${esc(c[1])}</span>`; };

  function table(host, opt) {
    const state = { q: '', sort: opt.sort || null, dir: opt.dir || 'desc', filters: {}, sel: new Set(), ...(opt.state || {}) };
    const key = 'ih_view_' + (opt.id || opt.title || 't');
    let page=0, limit=10;
    const sizes=[10,25,50,100];
    try {
      const saved=JSON.parse(localStorage.getItem(key));
      if (saved && typeof saved.q==='string' && ['asc','desc'].includes(saved.dir)) {
        state.q=saved.q;
        if (opt.cols.some(c=>c.key===saved.sort)) {
          state.sort=saved.sort;
          state.dir=saved.dir;
        }
        for (const f of opt.filters||[]) {
          const value=saved.filters?.[f.key];
          if (typeof value==='string' && f.options.some(o=>String(o.v)===value)) state.filters[f.key]=value;
        }
        if (sizes.includes(saved.limit)) limit=saved.limit;
      }
    } catch { /* Storage may be disabled or malformed. */ }
    const normalize=v=>String(v??'').toLowerCase().trim().replace(/\s+/g,' ');
    function rows() {
      let r = [...opt.rows];
      const query=normalize(state.q);
      if (query) {
        const terms=query.split(' ');
        r=r.filter(x=>{
          const fields=(opt.search||Object.keys(x)).map(k=>normalize(x[k]));
          return terms.every(term=>fields.some(field=>field.includes(term)));
        });
      }
      for (const [k, v] of Object.entries(state.filters)) if (v) r = r.filter(x => String(x[k]) === v);
      if (state.sort) r.sort((a, b) => { const A = a[state.sort], B = b[state.sort]; const n = typeof A === 'number' && typeof B === 'number'; const c = n ? A - B : String(A ?? '').localeCompare(String(B ?? '')); return state.dir === 'asc' ? c : -c; });
      return r;
    }
    function render() {
      const r = rows();
      const pages=Math.max(1,Math.ceil(r.length/limit));
      page=Math.min(page,pages-1);
      const visible=r.slice(page*limit,(page+1)*limit);
      host.innerHTML = `
        <div class="toolbar">
          <input class="inp search" aria-label="Cari dalam tabel" placeholder="${esc(opt.placeholder || 'Cari…')}" value="${esc(state.q)}" id="tq">
          ${(opt.filters || []).map(f => `<select class="inp" data-f="${f.key}"><option value="">${esc(f.label)}: semua</option>${f.options.map(o => `<option value="${esc(o.v)}" ${state.filters[f.key] === String(o.v) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`).join('')}
          ${opt.actions || ''}
          <button class="btn ghost sm" id="tSave" title="Simpan tampilan">Simpan tampilan</button>
          <button type="button" class="btn ghost sm" id="tReset" title="Hapus tampilan tersimpan dan kembali ke pengaturan awal">Atur ulang</button>
        </div>
        <div class="tbl-wrap"><div class="tbl-scroll"><table class="tbl">
          <thead><tr>${opt.bulk ? '<th style="width:34px"></th>' : ''}${opt.cols.map(c => `<th tabindex="0" aria-sort="${state.sort===c.key?(state.dir==='asc'?'ascending':'descending'):'none'}" data-s="${c.key}" class="${c.num ? 'num' : ''}">${esc(c.label)}${state.sort === c.key ? (state.dir === 'asc' ? ' ↑' : ' ↓') : ''}</th>`).join('')}${opt.rowActs ? '<th style="width:90px"></th>' : ''}</tr></thead>
          <tbody>${r.length ? visible.map(x => `<tr data-id="${x.id}" class="${state.sel.has(x.id) ? 'sel' : ''}">
            ${opt.bulk ? `<td><input type="checkbox" data-sel="${x.id}" ${state.sel.has(x.id) ? 'checked' : ''}></td>` : ''}
            ${opt.cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.render ? c.render(x) : esc(x[c.key])}</td>`).join('')}
            ${opt.rowActs ? `<td><div class="rowacts">${opt.rowActs(x)}</div></td>` : ''}</tr>`).join('')
            : `<tr><td colspan="99"><div class="empty"><b>${opt.rows.length?'Tidak ada hasil':'Belum ada data'}</b>${opt.rows.length?'Coba atur ulang filter.':esc(opt.empty || 'Data akan muncul di sini setelah tersedia.')}</div></td></tr>`}</tbody>
        </table></div>
        <div class="tbl-foot"><span aria-live="polite">${r.length} dari ${opt.rows.length} baris${state.sel.size ? ` • ${state.sel.size} dipilih` : ''}</span>
          <div class="pager"><select aria-label="Baris per halaman">${sizes.map(n=>`<option ${n===limit?'selected':''}>${n}</option>`).join('')}</select>
          <button aria-label="Sebelumnya" ${page?'':'disabled'}>‹</button>${page+1} / ${pages}<button aria-label="Berikutnya" ${page+1>=pages?'disabled':''}>›</button></div>
          ${state.sel.size && opt.bulkActs ? `<span style="margin-left:auto;display:flex;gap:8px">${opt.bulkActs}</span>` : ''}</div></div>`;
      host.querySelectorAll('.pager button').forEach((b,i)=>b.onclick=()=>{page+=i?1:-1;render()});
      host.querySelector('.pager select').onchange=e=>{limit=Number(e.target.value);page=0;render()};
      const qi = host.querySelector('#tq');
      qi.oninput = () => { page=0; state.sel.clear(); state.q = qi.value; const p = qi.selectionStart; render(); const n = host.querySelector('#tq'); n.focus(); n.setSelectionRange(p, p); };
      host.querySelectorAll('[data-f]').forEach(s => s.onchange = () => { page=0; state.sel.clear(); state.filters[s.dataset.f] = s.value; render(); });
      host.querySelectorAll('th[data-s]').forEach(th => th.onclick = () => { const k = th.dataset.s; state.dir = state.sort === k && state.dir === 'desc' ? 'asc' : 'desc'; page=0; state.sort = k; render(); });
      host.querySelectorAll('th[data-s]').forEach((th,i)=>th.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){
          e.preventDefault();th.click();host.querySelectorAll('th[data-s]')[i]?.focus();
        }
      });
      host.querySelectorAll('[data-sel]').forEach(c => c.onclick = e => { e.stopPropagation(); const id = Number(c.dataset.sel); c.checked ? state.sel.add(id) : state.sel.delete(id); render(); });
      host.querySelector('#tSave').onclick = () => {
        const {q,sort,dir,filters}=state;
        try { localStorage.setItem(key, JSON.stringify({q,sort,dir,filters,limit})); }
        catch { return warn('Browser tidak dapat menyimpan tampilan'); }
        ok('Tampilan disimpan untuk perangkat ini');
      };
      host.querySelector('#tReset').onclick = () => {
        try { localStorage.removeItem(key); }
        catch { warn('Tampilan hanya direset untuk sesi ini'); }
        Object.assign(state,{q:'',sort:opt.sort||null,dir:opt.dir||'desc',filters:{}});
        state.sel.clear();
        limit=10;
        page=0;
        render();
        host.querySelector('#tq').focus();
      };
      host.querySelectorAll('tbody tr[data-id]').forEach(tr => tr.onclick = e => {
        if (e.target.closest('[data-act]') || e.target.closest('input')) return;
        opt.onRow && opt.onRow(opt.rows.find(x => String(x.id) === tr.dataset.id));
      });
      host.querySelectorAll('[data-act]').forEach(b => b.onclick = e => {
        e.stopPropagation();
        const tr = b.closest('tr'); const row = opt.rows.find(x => String(x.id) === tr?.dataset.id);
        opt.onAct && opt.onAct(b.dataset.act, row, b);
      });
      opt.afterRender && opt.afterRender(host, state, r);
    }
    render();
    return { render, state, rows };
  }

  const HUES = ['#E3B341', '#2F6BFF', '#12B886', '#7C5CFF', '#F59F00', '#0EA5A5', '#F06595', '#E03131'];
  function bars(data, opts = {}) {
    const W = 560, H = opts.h || 180, pad = 30, n = data.length || 1;
    const max = Math.max(1, ...data.map(d => Math.abs(d.v)));
    const bw = Math.min(46, (W - pad * 2) / n - 10);
    return `<svg class="chart" viewBox="0 0 ${W} ${H + 34}" preserveAspectRatio="xMidYMid meet">
      ${[0, .5, 1].map(t => `<line x1="${pad}" x2="${W - pad}" y1="${pad + (H - pad) * t}" y2="${pad + (H - pad) * t}" stroke="#22304D" stroke-width="1"/>`).join('')}
      ${data.map((d, i) => {
        const x = pad + i * ((W - pad * 2) / n) + ((W - pad * 2) / n - bw) / 2;
        const h = Math.max(2, (Math.abs(d.v) / max) * (H - pad - 14));
        const y = H - h;
        return `<g><rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="5" fill="${HUES[i % 8]}" opacity=".9"><animate attributeName="height" from="0" to="${h}" dur=".6s" fill="freeze"/><animate attributeName="y" from="${H}" to="${y}" dur=".6s" fill="freeze"/></rect>
        <text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" font-size="10" fill="#A9B6CE">${short(d.v)}</text>
        <text x="${x + bw / 2}" y="${H + 16}" text-anchor="middle" font-size="10" fill="#6F7F9C">${esc(d.l)}</text></g>`;
      }).join('')}</svg>`;
  }
  function donut(data) {
    const total = data.reduce((a, d) => a + d.v, 0) || 1; let acc = 0; const R = 62, C = 2 * Math.PI * R;
    return `<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap"><svg width="150" height="150" viewBox="0 0 150 150">
      <circle cx="75" cy="75" r="${R}" fill="none" stroke="#1A2540" stroke-width="18"/>
      ${data.map((d, i) => { const frac = d.v / total, len = frac * C, off = acc * C; acc += frac;
        return `<circle cx="75" cy="75" r="${R}" fill="none" stroke="${HUES[i % 8]}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)" stroke-linecap="butt"><animate attributeName="stroke-dasharray" from="0 ${C}" to="${len} ${C - len}" dur=".7s" fill="freeze"/></circle>`; }).join('')}
      <text x="75" y="72" text-anchor="middle" font-size="19" font-weight="700" fill="#F2F5FB">${short(total)}</text>
      <text x="75" y="90" text-anchor="middle" font-size="10" fill="#6F7F9C">total</text></svg>
      <div class="legend" style="flex-direction:column;gap:7px">${data.map((d, i) => `<span><i style="background:${HUES[i % 8]}"></i>${esc(d.l)} · <b>${short(d.v)}</b></span>`).join('')}</div></div>`;
  }
  function spark(points) {
    const W = 520, H = 90, max = Math.max(1, ...points.map(p => p.v)), n = points.length || 1;
    const xy = points.map((p, i) => [10 + i * ((W - 20) / Math.max(1, n - 1)), H - 12 - (p.v / max) * (H - 26)]);
    const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3B341" stop-opacity=".38"/><stop offset="1" stop-color="#E3B341" stop-opacity="0"/></linearGradient></defs>
      <path d="${d} L ${xy[xy.length - 1]?.[0] || 10} ${H} L 10 ${H} Z" fill="url(#sg)"/>
      <path d="${d}" fill="none" stroke="#E3B341" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${xy.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#0B1220" stroke="#E3B341" stroke-width="2"/>`).join('')}</svg>`;
  }
  const progress = (p, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;
  const initials = n => String(n || '?').split(' ').slice(0, 2).map(x => x[0]).join('').toUpperCase();

  return { $, $$: (s, r = document) => [...r.querySelectorAll(s)], esc, money, short, dt, dtt, api, toast, ok, err, warn, drawer, closeDrawer, form, formDrawer, readForm, validForm, table, chip, bars, donut, spark, progress, initials, HUES, field };
})();