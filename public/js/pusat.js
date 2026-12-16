'use strict';
const el = (id) => document.getElementById(id),
  view = el('view'),
  notice = (t) => (el('status').textContent = t);
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const money = (n) => 'Rp' + Number(n).toLocaleString('id-ID');
let data;
async function api(url, body) {
  const r = await fetch(
    url.startsWith('/api/') ? url : '/api/v15/' + url,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  );
  if (r.status === 403 && url === 'home') {
    if (self === top) location.href = '/login';
    throw Error('Silakan masuk');
  }
  const result = await r.json();
  if (!r.ok) throw Error(result.error || 'Permintaan gagal');
  return result;
}
const box = (title, content) => '<article><h2>' + esc(title) + '</h2>' + content + '</article>';
const input = (key, label, value = '', type = 'text') =>
  '<label>' +
  esc(label) +
  '<input id="' +
  key +
  '" type="' +
  type +
  '" value="' +
  esc(value) +
  '"></label>';
const area = (key, label, value) =>
  '<label>' + esc(label) + '<textarea id="' + key + '">' + esc(value) + '</textarea></label>';
const button = (id, title) => '<button id="' + id + '">' + esc(title) + '</button>';
const select = (id, entries) =>
  '<select aria-label="' +
  id +
  '" id="' +
  id +
  '">' +
  entries.map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + '</option>').join('') +
  '</select>';
const table = (headers, rows) =>
  rows.length
    ? '<table><thead><tr>' +
      headers.map((x) => '<th>' + esc(x) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') +
      '</tbody></table>'
    : '<p>Belum ada data.</p>';
function bind(id, fn) {
  el(id).onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    notice('');
    try {
      await fn();
    } catch (err) {
      notice(err.message);
    } finally {
      btn.disabled = false;
    }
  };
}
const value = (id) => el(id).value.trim(),
  lines = (id) =>
    value(id)
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
const services = () =>
  select(
    'service',
    data.services.map((s) => [s.id, s.name]),
  );
async function save(url, body) {
  await api(url, body);
  await load();
  notice('Perubahan tersimpan.');
}
function account() {
  view.innerHTML =
    box(
      'Keamanan akun',
      '<p>' +
        esc(data.email) +
        ' · ' +
        (data.verified ? 'Terverifikasi' : 'Belum terverifikasi') +
        ' · 2FA ' +
        (data.second ? 'aktif' : 'nonaktif') +
        '</p>' +
        button('send', 'Kirim kode verifikasi') +
        input('code', 'Kode email') +
        '<label><input type="checkbox" id="second" ' +
        (data.second ? 'checked' : '') +
        '> Gunakan kode email saat masuk</label><div class="row">' +
        button('verify', 'Verifikasi dan simpan') +
        button('end', 'Keluar di semua perangkat') +
        '</div>',
    ) +
    box(
      'Sesi aktif',
      table(
        ['Perangkat', 'Masuk', 'Kedaluwarsa'],
        data.sessions.map((x) => [
          x.current ? 'Saat ini' : 'Sesi lain',
          esc(x.created_at),
          esc(new Date(x.expires).toLocaleString('id-ID')),
        ]),
      ) + button('others', 'Keluar di perangkat lain'),
    ) +
    box(
      'Riwayat akses',
      table(
        ['Waktu', 'Aktivitas', 'IP'],
        data.history.map((x) => [x.at, x.action, x.ip].map(esc)),
      ),
    );
  bind('send', async () => {
    await api('verify', {});
    notice('Periksa email. Kode berlaku lima menit.');
  });
  bind('verify', () => {
    if (!value('code')) throw Error('Isi kode');
    return save('verify', { code: value('code'), second: el('second').checked });
  });
  bind('others', () => save('others', {}));
  bind('end', async () => {
    await api('logout', {});
    location.href = '/login';
  });
}
function forms() {
  view.innerHTML =
    box('Formulir legalitas', services() + '<div id="fields"></div>') +
    box(
      'Arsip formulir',
      table(
        ['Layanan', 'Tanggal', 'Unduh'],
        data.submissions.map((x) => [
          '#' + x.id + ' ' + esc(x.title),
          esc(x.at),
          ['pdf', 'docx']
            .map((f) => '<a href="/api/v15/file/' + x.id + '/' + f + '">' + f.toUpperCase() + '</a>')
            .join(' · '),
        ]),
      ),
    );
  (el('service').onchange = () => {
    const id = +value('service'),
      labels = JSON.parse(data.services.find((s) => s.id === id)?.fields || '[]');
    el('fields').innerHTML = labels.length
      ? labels.map(field16).join('') + button('submit', 'Kirim formulir')
      : '<p>Formulir belum tersedia untuk layanan ini.</p>';
    if (labels.length)
      bind('submit', async () =>
        save('submit', { id, labels, answers: await Promise.all(labels.map(answer16)) }),
      );
    const existing = el('attachments16');
    if (existing) existing.remove();
    if (data.studio.files.length)
      view.insertAdjacentHTML(
        'beforeend',
        '<div id="attachments16">' +
          box(
            'Lampiran',
            data.studio.files
              .map(
                (f) =>
                  '<p><a href="/api/v15/attachment/' +
                  f.id +
                  '">Formulir #' +
                  f.submission +
                  ' · Lampiran ' +
                  (f.idx + 1) +
                  '</a></p>',
              )
              .join(''),
          ) +
          '</div>',
      );
  })();
}
function builder() {
  view.innerHTML = box(
    'Formulir dan persyaratan',
    services() +
      '<p>Satu isian wajib per baris. Contoh Nama, Email|email, Modal|number, Tanggal|date, Badan|select|PT;CV, Setuju|check, KTP|file. Total lampiran maksimal 1 MiB. Checklist berlaku untuk pesanan baru.</p><div id="fields"></div>',
  );
  (el('service').onchange = () => {
    const id = +value('service');
    if (!id) return;
    el('fields').innerHTML =
      area(
        'labels',
        'Pertanyaan dan tipe',
        JSON.parse(data.services.find((s) => s.id === id).fields || '[]').join('\n'),
      ) +
      area(
        'checks',
        'Checklist',
        JSON.parse(data.requirements.find((s) => s.id === id).requirements || '[]')
          .map((x) => x.label)
          .join('\n'),
      ) +
      area(
        'flow16',
        'Tahapan per baris, urutan|internal, client, third atau qa|nama. Gunakan nomor sama untuk tahap paralel.',
        JSON.parse(data.requirements.find((s) => s.id === id).workflow || '[]')
          .map((x) => [x.grp, x.kind, x.name].join('|'))
          .join('\n'),
      ) +
      button('build', 'Simpan layanan');
    bind('build', () =>
      save('builder', {
        id,
        fields: lines('labels'),
        checklist: lines('checks'),
        workflow: lines('flow16'),
      }),
    );
  })();
}
function pricing() {
  const tiers = ['Silver', 'Gold', 'Platinum'];
  view.innerHTML = box(
    'Harga mitra per layanan',
    '<p>Harga khusus tiap mitra tetap diutamakan. Kosongkan untuk memakai harga mitra bawaan.</p>' +
      select(
        'service',
        data.requirements.map((x) => [x.id, x.name]),
      ) +
      '<div id="rates"></div>',
  );
  (el('service').onchange = () => {
    const s = data.requirements.find((x) => x.id === +value('service'));
    if (!s) return;
    el('rates').innerHTML =
      '<p>Harga minimum publik ' +
      (s.minimum ? money(s.minimum) : 'belum ditetapkan') +
      '</p><div class="grid">' +
      tiers
        .map((t) =>
          input(t, t, data.prices.find((x) => x.code === s.code && x.tier === t)?.price, 'number'),
        )
        .join('') +
      '</div>' +
      button('applyPrice', 'Simpan tarif');
    bind('applyPrice', () =>
      save('price', { id: s.id, ...Object.fromEntries(tiers.map((t) => [t, value(t)])) }),
    );
  })();
}
function config() {
  const names = {
    brand_name: 'Nama perusahaan',
    brand_email: 'Email',
    brand_phone: 'WhatsApp (62…)',
    brand_address: 'Alamat',
    color: 'Warna tombol (#17394a)',
    banner: 'Teks banner',
    footer: 'Catatan footer',
    og: 'URL gambar Open Graph',
    ga: 'Google Analytics (G-…)',
    pixel: 'Meta Pixel',
    voucher: 'Kode voucher',
    discount: 'Potongan (%)',
    until: 'Berlaku sampai',
    commission: 'Komisi pesanan baru (%)',
    backupHour: 'Jam backup UTC (0–23, kosong untuk nonaktif)',
  };
  view.innerHTML = box(
    'Website dan bisnis',
    '<p>Logo, artikel, layanan per kota dan konten lain tersedia di menu Website pada portal.</p><div class="grid">' +
      Object.entries(names)
        .map(([k, t]) => input(k, t, data.config[k], k === 'until' ? 'date' : 'text'))
        .join('') +
      '</div>' +
      area('nav', 'Navigasi per baris, contoh Layanan|#layanan atau Masuk|/login', data.config.nav) +
      '<label><input id="maintenance" type="checkbox" ' +
      (data.config.maintenance ? 'checked' : '') +
      '> Mode pemeliharaan (hanya pemilik dapat masuk)</label>' +
      button('saveConfig', 'Simpan pengaturan'),
  );
  bind('saveConfig', () =>
    save('config', {
      ...Object.fromEntries([...Object.keys(names), 'nav'].map((k) => [k, value(k)])),
      maintenance: el('maintenance').checked,
    }),
  );
}
function copyEditor() {
  view.innerHTML = box(
    'Teks halaman utama',
    '<p>Isi hanya teks yang ingin diubah. Kosongkan untuk kembali ke bawaan. Konten dinamis dari menu Website mendapat prioritas.</p><div class="grid">' +
      data.texts.map((x) => input('txt' + x.id, x.label, x.value)).join('') +
      '</div>' +
      button('saveText', 'Simpan teks'),
  );
  bind('saveText', () =>
    save('texts', { rows: data.texts.map((x) => ({ id: x.id, value: value('txt' + x.id) })) }),
  );
}
function system() {
  const [free, total] = data.disk.map((n) => (n / 1073741824).toFixed(2));
  view.innerHTML =
    box(
      'Penyimpanan dan cadangan',
      '<p>' +
        free +
        ' GiB tersedia dari ' +
        total +
        ' GiB pada volume database.</p><p>Cadangan terjadwal terakhir — ' +
        esc(data.lastBackup?.folder || 'belum ada') +
        '</p>' +
        button('backup', 'Buat cadangan'),
    ) +
    box(
      'Akses karyawan',
      '<p>Batasi grup API sesuai peran. Pisahkan dengan koma, misalnya orders, payments, documents. Gunakan readonly untuk memblokir perubahan.</p>' +
        data.users
          .map(
            (x) =>
              input('u' + x.id, x.name + ' · ' + x.role, JSON.parse(x.denied || '[]').join(', ')) +
              button('a' + x.id, 'Simpan batasan'),
          )
          .join(''),
    ) +
    box(
      'Keranjang sampah',
      table(
        ['Modul', 'Data', ''],
        data.trash.map((x) => [esc(x.type), esc(x.label), button(x.type + x.id, 'Pulihkan')]),
      ),
    );
  bind('backup', async () => notice('Cadangan selesai — ' + (await api('backup', {})).folder));
  data.users.forEach((x) =>
    bind('a' + x.id, () =>
      save('access', {
        uid: x.id,
        denied: value('u' + x.id)
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      }),
    ),
  );
  data.trash.forEach((x) => bind(x.type + x.id, () => save('restore', { type: x.type, id: x.id })));
}
function business() {
  const owner = data.role === 'owner';
  view.innerHTML =
    (owner
      ? box(
          'Nilai pesanan per bulan',
          table(
            ['Bulan', 'Pesanan', 'Selesai', 'Nilai pesanan'],
            data.stats.map((x) => [esc(x.bulan), x.pesanan, x.selesai, money(x.nilai)]),
          ),
        )
      : box(
          'Tautan referral',
          input(
            'ref',
            'Bagikan kepada calon klien',
            location.origin + '/daftar?ref=' + encodeURIComponent(data.ref || ''),
          ),
        )) +
    box(
      'Komisi pesanan selesai dan lunas',
      table(
        ['Pesanan', 'ID mitra', 'Komisi', 'Pembayaran'],
        (data.commissions || []).map((x) => [
          esc(x.code),
          x.partner,
          money(x.amount),
          x.at ? esc(x.at) : owner && x.amount ? button('pay' + x.id, 'Catat lunas') : 'Menunggu',
        ]),
      ),
    );
  if (owner)
    data.commissions
      .filter((x) => !x.at && x.amount)
      .forEach((x) =>
        bind('pay' + x.id, () => {
          if (confirm('Sudah mentransfer ' + money(x.amount) + '?'))
            return save('payout', { id: x.id, amount: x.amount });
        }),
      );
}
const names = {
  services: 'Layanan',
  website: 'Website',
  clients: 'Klien',
  partners: 'Mitra',
  vendors: 'Vendor',
  leads: 'Prospek',
  prices: 'Harga tingkat',
  orders: 'Pesanan',
  documents: 'Dokumen',
  invoices: 'Tagihan',
  payments: 'Pembayaran',
  expenses: 'Pengeluaran',
};
function files() {
  const cols = {
    ...data.tables,
    services:
      'kode kategori nama publik minimum mitra catatan hpp hari deskripsi alur syarat populer'.split(
        ' ',
      ),
    website: 'jenis judul isi kode tayang harga kota provinsi tahun'.split(' '),
  };
  view.innerHTML = box(
    'Pertukaran data',
    select('module', Object.entries(names)) +
      select('format', [
        ['xlsx', 'Excel'],
        ['csv', 'CSV'],
      ]) +
      '<p>Impor maksimal 500 baris. Untuk modul baru, selesaikan keputusan MIGRASI di Pengaturan Owner. Harga tingkat mengganti nilai untuk kode dan tingkat yang sama. Transaksi dan dokumen hanya dapat diekspor.</p><div class="row">' +
      button('export', 'Ekspor') +
      button('template', 'Template') +
      '</div><div id="upload">' +
      input('file', 'Pilih .xlsx atau .csv', '', 'file') +
      button('import', 'Periksa dan impor') +
      '</div>',
  );
  const type = () => value('module');
  el('module').onchange = () => (el('upload').hidden = el('template').hidden = !cols[type()]);
  async function download(template) {
    const t = type(),
      ext = value('format'),
      rows = template ? [] : await api('export/' + t),
      keys = cols[t] || Object.keys(rows[0] || {});
    if (!keys.length) throw Error('Belum ada data');
    const sheet = [keys, ...rows.map((r) => keys.map((k) => r[k] ?? ''))];
    let bytes;
    if (ext === 'csv')
      bytes =
        '\ufeff' +
        sheet
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^(?=\s*[=+@-])/, "'")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(','),
          )
          .join('\r\n');
    else {
      const wb = new ExcelJS.Workbook(),
        ws = wb.addWorksheet(names[t]);
      ws.addRows(sheet);
      ws.columns.forEach((c) => (c.width = 24));
      ws.getRow(1).font = { bold: true };
      bytes = await wb.xlsx.writeBuffer();
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes]));
    a.download = (template ? 'Template-' : '') + t + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  bind('export', () => download(false));
  bind('template', () => download(true));
  bind('import', async () => {
    const t = type(),
      keys = cols[t],
      file = el('file').files[0];
    if (!file || file.size > 3145728) throw Error('Pilih file maksimum 3 MB');
    let rows = [];
    if (/\.csv$/i.test(file.name)) rows = csv(await file.text());
    else {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.getWorksheet(names[t]) || wb.worksheets[0];
      ws.eachRow((r) => {
        if (r.cellCount > keys.length) throw Error('Kolom berlebih');
        rows.push(keys.map((_, i) => r.getCell(i + 1).value ?? ''));
      });
    }
    if (JSON.stringify(rows.shift()) !== JSON.stringify(keys) || !rows.length || rows.length > 500)
      throw Error('Periksa header dan jumlah baris');
    const records = rows.map((r, i) => {
      if (r.length !== keys.length || r.some((v) => !['string', 'number'].includes(typeof v)))
        throw Error('Periksa baris ' + (i + 2));
      return { row: i + 2, ...Object.fromEntries(keys.map((k, j) => [k, r[j]])) };
    });
    if (['services', 'website'].includes(t)) {
      const body = { services: [], website: [], [t]: records },
        url = '/api/import14',
        x = await api(url, body);
      if (!confirm('Tambah ' + x[t] + ' baris?')) return;
      await api(url, { ...body, confirm: x.token });
    } else if (confirm('Proses ' + records.length + ' baris ' + names[t] + '?'))
      await api('import', { type: t, rows: records });
    else return;
    await load();
    notice('Impor selesai.');
  });
}
function csv(text) {
  const rows = [];
  let row = [],
    v = '',
    quoted = false;
  text = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        v += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      row.push(v.replace(/^'(?=\s*[=+@-])/, ''));
      v = '';
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else v += c;
  }
  if (quoted) throw Error('Kutip CSV tidak lengkap');
  return rows;
}
async function load() {
  view.innerHTML = '<div class="loading16" aria-label="Memuat"></div>';
  data = await api('home');
  data.studio = await api('studio');
  el('email').textContent = data.email;
  const tabs = { forms: ['Formulir', forms], account: ['Akun', account] };
  if (data.role === 'owner')
    Object.assign(tabs, {
      business: ['Analitik & komisi', business],
      builder: ['Editor formulir', builder],
      pricing: ['Harga mitra', pricing],
      files: ['Impor & ekspor', files],
      config: ['Pengaturan', config],
      copy: ['Teks beranda', copyEditor],
      system: ['Sistem', system],
    });
  if (data.role === 'mitra') tabs.business = ['Referral', business];
  tabs16(tabs);
  const key = Object.hasOwn(tabs, location.hash.slice(1))
    ? location.hash.slice(1)
    : Object.keys(tabs)[0];
  document.querySelector('nav').innerHTML = Object.keys(tabs)
    .map((k) => button(k, tabs[k][0]))
    .join('');
  for (const k in tabs)
    bind(k, () => {
      location.hash = k;
    });
  el(key).classList.add('active');
  notice('');
  await tabs[key][1]();
  document.querySelector('h1').textContent = tabs[key][0];
  pageTables16();
}
window.onhashchange = () => load().catch((e) => notice(e.message));
window.onhashchange();
