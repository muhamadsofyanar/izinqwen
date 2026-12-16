'use strict';
if (self !== top) document.body.classList.add('embedded');
function tabs16(tabs) {
  const f = data.studio.features;
  if (f.forms === false) delete tabs.forms;
  tabs.authenticator = ['Authenticator', auth16];
  if (data.role === 'owner')
    Object.assign(tabs, {
      layout: ['Desain', layout16],
      pages: ['Halaman & media', pages16],
      letters: ['Surat', letters16],
      features: ['Otomatisasi', features16],
      permissions: ['Hak akses', permissions16],
      outbox: ['Integrasi', outbox16],
      calendar: ['Kalender', calendar16],
      metrics: ['Laporan', metrics16],
    });
  if (data.role === 'owner' && f.crm !== false) tabs.crm = ['Penawaran', crm16];
  if (data.role === 'owner' && f.promo !== false) tabs.promo = ['Voucher', promo16];
  if (['mitra', 'owner'].includes(data.role) && f.payout !== false)
    tabs.partner = ['Pencairan', partner16];
}
const check16 = (id, text, on) =>
  '<label><input type="checkbox" id="' +
  id +
  '" ' +
  (on ? 'checked' : '') +
  '> ' +
  esc(text) +
  '</label>';
const bool16 = (id) => el(id).checked;
const num16 = (id) => Number(value(id));
const date16 = (n = 0) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
function field16(raw, i) {
  const [label, type = 'text', options = ''] = raw.split('|').map((x) => x.trim()),
    id = 'f' + i;
  if (type === 'select')
    return (
      '<label>' +
      esc(label) +
      select(id, [['', 'Pilih…'], ...options.split(';').map((x) => [x.trim(), x.trim()])]) +
      '</label>'
    );
  if (type === 'check') return check16(id, label, false);
  return input(
    id,
    label,
    '',
    ['text', 'file', 'date', 'email', 'number'].includes(type) ? type : 'text',
  );
}
async function bytes16(f, max = 1048576) {
  if (!f || f.size > max) throw Error('Periksa ukuran berkas');
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(f);
  });
}
function answer16(_, i) {
  const id = 'f' + i,
    a = el(id);
  if (a.type === 'file') {
    const total = [...view.querySelectorAll('input[type=file]')].reduce(
      (n, x) => n + (x.files[0]?.size || 0),
      0,
    );
    if (total > 1048576) throw Error('Maksimal total 1 MiB');
    return bytes16(a.files[0]);
  }
  return a.type === 'checkbox' ? (a.checked ? 'Ya' : '') : value(id);
}
function qr16(s) {
  const q = qrcode(0, 'M');
  q.addData(s);
  q.make();
  return q.createSvgTag(4, 4);
}
function auth16() {
  const active = data.studio.totp;
  view.innerHTML = box(
    'Authenticator',
    '<p>Kode enam digit menggantikan OTP email selama aktif. Pastikan Anda menyimpan kunci di tempat aman.</p>' +
      input('pass16', 'Kata sandi saat ini', '', 'password') +
      (!active ? button('start16', 'Buat QR') : '') +
      '<div id="qr16"></div>' +
      input('code16', 'Kode enam digit') +
      button('verify16', active ? 'Nonaktifkan' : 'Aktifkan'),
  );
  if (!active)
    bind('start16', async () => {
      const r = await api('authenticator', { password: value('pass16'), action: 'start' });
      el('qr16').innerHTML = qr16(r.uri) + '<p>' + esc(r.secret) + '</p>';
    });
  bind('verify16', () => save('authenticator', { password: value('pass16'), code: value('code16') }));
}
function letters16() {
  view.innerHTML = box(
    'Template PDF dan Word',
    services() +
      '<p>Gunakan {{nama label}} sesuai formulir, {{tanggal}}, {{nomor}}, dan {{layanan}}. Kosongkan untuk format daftar jawaban. Perubahan hanya untuk pengajuan baru.</p><div id="editor16"></div>',
  );
  (el('service').onchange = () => {
    const id = num16('service'),
      r = data.studio.letters.find((x) => x.section === 'letter-' + id);
    const labels = JSON.parse(data.services.find((x) => x.id === id)?.fields || '[]').map((x) =>
      x.split('|')[0].trim(),
    );
    el('editor16').innerHTML =
      '<p>' +
      labels.map((x) => esc('{{' + x + '}}')).join(' · ') +
      '</p><div class="row">' +
      button('power16', 'Surat kuasa') +
      button('declare16', 'Pernyataan') +
      '</div>' +
      area('text16', 'Naskah', r ? JSON.parse(r.body).text : '') +
      button('submit16', 'Simpan template');
    for (const k of ['power16', 'declare16'])
      bind(k, () => {
        el('text16').value =
          (k === 'power16' ? 'SURAT KUASA' : 'SURAT PERNYATAAN') +
          '\nNomor {{nomor}} · {{tanggal}}\n\n' +
          labels.map((l) => l + ' — {{' + l + '}}').join('\n') +
          '\n\n' +
          (k === 'power16'
            ? 'Dengan ini saya memberikan kuasa kepada [nama penerima] untuk mengurus {{layanan}} sesuai ruang lingkup yang disepakati.'
            : 'Saya menyatakan bahwa informasi pengajuan {{layanan}} di atas sesuai dengan keadaan sebenarnya.') +
          '\n\nTanda tangan\n\n________________';
      });
    bind('submit16', () => save('letter', { id, text: value('text16') }));
  })();
}
function layout16() {
  const { layout: c, ids, media } = data.studio,
    order = [...(c.order || ids)],
    hidden = new Set(c.hidden || []);
  const labels = {
    layanan: 'Layanan',
    profile: 'Profil',
    karya: 'Portofolio',
    alur: 'Alur',
    voices: 'Testimoni',
    faq: 'FAQ',
    kontak: 'Kontak',
    extra: 'Artikel & wilayah',
  };
  view.innerHTML = box(
    'Susunan beranda',
    '<div class="grid"><div><p>Geser bagian atau gunakan tombol panah.</p><div id="sort16"></div><label>Font' +
      select(
        'font16',
        ['inherit', 'Arial', 'Georgia', 'Montserrat'].map((x) => [x, x]),
      ) +
      '</label>' +
      input('size16', 'Ukuran paragraf (14–22 px)', c.size || 16, 'number') +
      '<label>Favicon' +
      select('icon16', [['', 'Logo utama'], ...media.map((x) => [x, x])]) +
      '</label>' +
      button('publish16', 'Terbitkan') +
      '</div><div><div class="row">' +
      button('phone16', 'Ponsel') +
      button('wide16', 'Desktop') +
      '</div><div id="viewport16"><iframe title="Pratinjau" id="preview16" src="/?preview=1"></iframe></div></div></div>',
  );
  el('font16').value = c.font || 'inherit';
  el('icon16').value = c.icon || '';
  const config = () => ({
    order,
    hidden: [...hidden],
    font: value('font16'),
    size: num16('size16'),
    icon: value('icon16'),
  });
  const preview = () =>
    el('preview16').contentWindow.postMessage({ layout16: config() }, location.origin);
  function resize(w) {
    const scale = Math.min(1, el('viewport16').clientWidth / w);
    el('preview16').style.cssText =
      'transform-origin:0 0;border:none;width:' +
      w +
      'px;height:' +
      Math.floor(610 / scale) +
      'px;transform:scale(' +
      scale +
      ')';
  }
  bind('phone16', () => resize(390));
  bind('wide16', () => resize(1280));
  el('preview16').onload = () => {
    resize(390);
    preview();
  };
  el('font16').onchange = el('size16').oninput = preview;
  function draw() {
    el('sort16').innerHTML = order
      .map(
        (x, i) =>
          '<div class="row sort16" draggable="true" data-index="' +
          i +
          '">' +
          check16('visible' + i, labels[x], !hidden.has(x)) +
          button('up' + i, '↑') +
          button('down' + i, '↓') +
          '</div>',
      )
      .join('');
    const move = (i, j) => {
      if (j < 0 || j >= order.length) return;
      order.splice(j, 0, order.splice(i, 1)[0]);
      draw();
      preview();
    };
    document.querySelectorAll('.sort16').forEach((r, i) => {
      el('visible' + i).onchange = () => {
        bool16('visible' + i) ? hidden.delete(order[i]) : hidden.add(order[i]);
        preview();
      };
      bind('up' + i, () => move(i, i - 1));
      bind('down' + i, () => move(i, i + 1));
      r.ondragstart = (e) => e.dataTransfer.setData('text/plain', String(i));
      r.ondragover = (e) => e.preventDefault();
      r.ondrop = (e) => {
        e.preventDefault();
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (Number.isInteger(from) && from >= 0 && from < order.length) move(from, i);
      };
    });
  }
  draw();
  bind('publish16', () => save('layout', config()));
}
function pages16() {
  const { revisions, media } = data.studio;
  view.innerHTML =
    box(
      'Halaman mandiri',
      input('slug16', 'Slug /halaman/…') +
        input('title16', 'Judul') +
        area('body16', 'Isi', '') +
        check16('published16', 'Terbitkan', false) +
        button('page16', 'Simpan halaman'),
    ) +
    box(
      'Halaman per kota',
      services() +
        area('cities16', 'Satu kota per baris', '') +
        area(
          'cityTemplate',
          'Konten dengan variabel',
          'Hubungi tim kami untuk {{layanan}} di {{kota}}.',
        ) +
        check16('cityPublic', 'Terbitkan sekarang', false) +
        button('citiesSave', 'Buat halaman kota'),
    ) +
    box(
      'Halaman tersimpan',
      '<div class="row">' +
        button('bulkPublish', 'Terbitkan pilihan') +
        button('bulkDraft', 'Jadikan draf') +
        '</div>' +
        table(
          ['Pilih', 'Judul', 'Alamat', ''],
          data.studio.pages.map((x, i) => [
            check16('bulk' + i, '', false),
            esc(x.title),
            x.published
              ? '<a target="_blank" href="/halaman/' + esc(x.slug) + '">' + esc(x.slug) + '</a>'
              : 'Draf',
            button('openpage' + i, 'Buka editor'),
          ]),
        ),
    ) +
    box(
      'Media website',
      input('image16', 'JPEG hingga 1,2 MB', '', 'file') +
        button('upload16', 'Unggah') +
        '<div class="grid">' +
        media
          .map(
            (x) =>
              '<a target="_blank" href="/media/' +
              x +
              '"><img loading="lazy" width="120" src="/media/' +
              x +
              '"><small>' +
              esc(x) +
              '</small></a>',
          )
          .join('') +
        '</div>',
    ) +
    box(
      'Riwayat desain, halaman dan surat',
      table(
        ['Bagian', 'Waktu', 'Tindakan'],
        revisions.map((x) => [
          esc(x.section),
          esc(x.at),
          button('rev' + x.id, 'Pulihkan') +
            (x.section.startsWith('page-') ? button('edit' + x.id, 'Edit') : ''),
        ]),
      ),
    );
  for (const key of ['bulkPublish', 'bulkDraft'])
    bind(key, () => {
      const slugs = data.studio.pages.filter((x, i) => bool16('bulk' + i)).map((x) => x.slug);
      if (!slugs.length) throw Error('Pilih halaman');
      if (confirm('Perbarui ' + slugs.length + ' halaman?'))
        return save('bulk-pages', { slugs, published: key === 'bulkPublish' });
    });
  data.studio.pages.forEach((x, i) =>
    bind('openpage' + i, () => {
      el('title16').value = x.title;
      el('slug16').value = x.slug;
      el('body16').value = x.text;
      el('published16').checked = x.published;
      el('slug16').focus();
    }),
  );
  bind('citiesSave', () =>
    save('cities', {
      service: num16('service'),
      cities: lines('cities16'),
      template: value('cityTemplate'),
      published: bool16('cityPublic'),
    }),
  );
  bind('upload16', async () => {
    await api('/api/web/media', { data: await bytes16(el('image16').files[0], 1200000) });
    await load();
  });
  bind('page16', () =>
    save('page', {
      slug: value('slug16'),
      title: value('title16'),
      text: value('body16'),
      published: bool16('published16'),
    }),
  );
  revisions.forEach((x) => {
    bind('rev' + x.id, () => {
      if (confirm('Pulihkan versi ' + x.at + '?')) return save('revision', { id: x.id });
    });
    if (el('edit' + x.id))
      bind('edit' + x.id, () => {
        const p = JSON.parse(x.body);
        el('title16').value = p.title;
        el('slug16').value = p.slug;
        el('body16').value = p.text;
        el('published16').checked = p.published;
        el('slug16').focus();
      });
  });
}
function features16() {
  const { rules: r, features: f, health: h, errors } = data.studio;
  const list = {
    forms: 'Pengajuan formulir',
    promo: 'Penukaran voucher',
    automation: 'Penjadwalan, SLA dan kenaikan tingkat',
    messages: 'Pengiriman pesan operasional',
    crm: 'Penawaran dan tindak lanjut',
    payout: 'Pengajuan pencairan',
    pages: 'Halaman mandiri',
  };
  view.innerHTML =
    box(
      'Fitur aktif',
      Object.entries(list)
        .map(([k, v]) => check16('toggle' + k, v, f[k] !== false))
        .join('') + button('toggles', 'Simpan fitur'),
    ) +
    box(
      'Aturan operasional',
      check16('assign16', 'Pilih staf ops dengan pesanan aktif paling sedikit', r.assign) +
        input('sla16', 'Pengingat sebelum tenggat (hari)', r.sla ?? 2, 'number') +
        input('gold16', 'Omzet selesai untuk Gold (Rp)', r.gold || 0, 'number') +
        input('platinum16', 'Omzet selesai untuk Platinum (Rp)', r.platinum || 0, 'number') +
        input('keep16', 'Cadangan lokal yang disimpan (0 tanpa penghapusan)', r.keep || 0, 'number') +
        button('rule16', 'Simpan aturan'),
    ) +
    box(
      'Kesehatan server',
      '<p>Node ' +
        esc(h.node) +
        ' · Aktif ' +
        h.uptime +
        ' detik · SQLite ' +
        (h.database / 1048576).toFixed(2) +
        ' MiB · S3 ' +
        (h.s3 ? 'dikonfigurasi' : 'belum dikonfigurasi') +
        '</p>' +
        table(
          ['Waktu', 'Modul', 'Kode'],
          errors.map((x) => [x.at, x.area, x.code].map(esc)),
        ),
    );
  bind('toggles', () =>
    save('features', Object.fromEntries(Object.keys(list).map((k) => [k, bool16('toggle' + k)]))),
  );
  bind('rule16', () => {
    if (
      num16('keep16') &&
      !confirm('Cadangan lokal yang melebihi batas akan dihapus setelah backup baru. Lanjutkan?')
    )
      return;
    return save('rules', {
      assign: bool16('assign16'),
      sla: num16('sla16'),
      gold: num16('gold16'),
      platinum: num16('platinum16'),
      keep: num16('keep16'),
    });
  });
}
function permissions16() {
  const { rights, matrix } = data.studio;
  view.innerHTML = box(
    'Batas akses karyawan',
    select(
      'staff16',
      data.users.map((x) => [x.id, x.name + ' · ' + x.role]),
    ) +
      '<p>Centang tindakan yang diblokir. Peran awal tetap membatasi akses.</p><div id="rights16"></div>',
  );
  (el('staff16').onchange = () => {
    const uid = num16('staff16');
    if (!uid) return;
    const deny = JSON.parse(matrix.find((x) => x.uid === uid)?.body || '[]');
    el('rights16').innerHTML =
      table(
        ['Grup API', 'Baca', 'Tulis', 'Hapus'],
        rights.map((k) => [
          esc(k),
          ...['read', 'write', 'delete'].map((a) =>
            check16(k + '.' + a, 'Blokir', deny.includes(k + '.' + a)),
          ),
        ]),
      ) + button('save16', 'Simpan batasan');
    bind('save16', () =>
      save('rights', {
        uid,
        deny: [...document.querySelectorAll('#rights16 input:checked')].map((x) => x.id),
      }),
    );
  })();
}
function promo16() {
  const { promos } = data.studio;
  view.innerHTML =
    box(
      'Voucher pesanan langsung',
      '<div class="grid">' +
        input('voucher16', 'Kode kapital') +
        input('discount16', 'Diskon (%)', 10, 'number') +
        input('until16', 'Akhir berlaku', date16(30), 'date') +
        input('quota16', 'Kuota (0 tanpa batas)', 0, 'number') +
        input('min16', 'Belanja minimum', 0, 'number') +
        '<label>Layanan' +
        select('target16', [[0, 'Semua'], ...data.services.map((x) => [x.id, x.name])]) +
        '</label></div>' +
        check16('active16', 'Aktif', true) +
        button('promoSave', 'Simpan kode'),
    ) +
    box(
      'Pemakaian',
      table(
        ['Kode', 'Diskon', 'Terpakai', 'Akhir', 'Status', ''],
        promos.map((p, i) => [
          esc(p.code),
          p.discount + '%',
          p.used + ' / ' + (p.quota || '∞'),
          esc(p.until),
          p.active ? 'Aktif' : 'Nonaktif',
          button('change' + i, 'Edit'),
        ]),
      ),
    );
  promos.forEach((p, i) =>
    bind('change' + i, () => {
      for (const [k, v] of Object.entries({
        voucher: p.code,
        discount: p.discount,
        until: p.until,
        quota: p.quota,
        min: p.minimum,
        target: p.service,
      }))
        el(k + '16').value = v;
      el('active16').checked = p.active;
      el('voucher16').focus();
    }),
  );
  bind('promoSave', () =>
    save('promo', {
      code: value('voucher16'),
      discount: num16('discount16'),
      until: value('until16'),
      quota: num16('quota16'),
      minimum: num16('min16'),
      service: num16('target16'),
      active: bool16('active16'),
    }),
  );
}
function partner16() {
  const d = data.studio,
    owner = data.role === 'owner',
    rows = data.commissions || [],
    pending = d.requests || [],
    available = rows.filter((x) => !x.at && !pending.some((p) => p.oid === x.id));
  view.innerHTML = owner
    ? box(
        'Pengajuan komisi',
        table(
          ['Mitra', 'Pesanan', 'Jumlah', 'Status', 'Tindakan'],
          pending.map((x) => [
            esc(x.name),
            x.oid,
            money(x.amount),
            esc(x.status),
            x.status === 'pending'
              ? button('accept' + x.oid, 'Setujui') + button('deny' + x.oid, 'Tolak')
              : '',
          ]),
        ),
      ) + '<p>Setelah transfer dilakukan, catat lunas pada Komisi.</p>'
    : box(
        'Saldo dapat diajukan',
        '<h2>' +
          money(available.reduce((a, x) => a + x.amount, 0)) +
          '</h2><p>Omzet pesanan selesai ' +
          money(d.score) +
          ' · Target Gold ' +
          money(d.target) +
          '</p>' +
          table(
            ['Pesanan', 'Komisi', 'Status'],
            rows.map((x) => [
              esc(x.code),
              money(x.amount),
              x.at
                ? 'Dibayar'
                : esc(pending.find((p) => p.oid === x.id)?.status) || button('ask' + x.id, 'Ajukan'),
            ]),
          ),
      ) +
      box('QR referral', qr16(location.origin + '/daftar?ref=' + encodeURIComponent(data.ref || '')));
  if (owner)
    pending
      .filter((p) => p.status === 'pending')
      .forEach((x) => {
        for (const k of ['accept', 'deny'])
          bind(k + x.oid, () =>
            save('decision', { id: x.oid, status: k === 'accept' ? 'approved' : 'rejected' }),
          );
      });
  else available.forEach((x) => bind('ask' + x.id, () => save('request', { id: x.id })));
}
function crm16() {
  const { leads, calls, offers } = data.studio;
  view.innerHTML =
    box(
      'Prospek dan penawaran',
      select(
        'lead16',
        leads.map((x) => [x.id, x.name + ' · ' + x.status]),
      ) +
        area('note16', 'Catatan komunikasi', '') +
        input('due16', 'Ingatkan tim pada', date16(1), 'date') +
        button('call16', 'Jadwalkan tindak lanjut') +
        '<p>Pilih satu atau beberapa layanan untuk satu paket penawaran. Berlaku 14 hari.</p>' +
        data.services
          .filter((x) => x.price > 0)
          .map((x) => check16('svc' + x.id, x.name + ' · ' + money(x.price), false))
          .join('') +
        button('offer16', 'Buat penawaran'),
    ) +
    box(
      'Penawaran',
      table(
        ['Calon klien', 'Total', 'Batas', 'PDF', 'Pesanan'],
        offers.map((x) => [
          esc(x.name),
          money(x.amount),
          esc(x.until),
          '<a href="/api/v15/offer/' + x.id + '">Unduh</a>',
          x.oid ? '#' + x.oid : button('convert' + x.id, 'Konversi'),
        ]),
      ),
    ) +
    box(
      'Komunikasi',
      table(
        ['Nama', 'Catatan', 'Jadwal', 'Pengingat'],
        calls.map((x) => [esc(x.name), esc(x.note), esc(x.due), x.done ? 'Diproses' : 'Menunggu']),
      ),
    );
  bind('call16', () =>
    save('contact', { lead: num16('lead16'), note: value('note16'), due: value('due16') }),
  );
  bind('offer16', () =>
    save('offer', {
      lead: num16('lead16'),
      ids: data.services.filter((x) => el('svc' + x.id)?.checked).map((x) => x.id),
    }),
  );
  offers
    .filter((x) => !x.oid)
    .forEach((x) =>
      bind('convert' + x.id, async () => {
        if (x.until < date16()) throw Error('Penawaran kedaluwarsa');
        if (!confirm('Konversi ' + x.name + ' menjadi klien dan buat pesanan ' + money(x.amount) + '?'))
          return;
        if (!x.client_id) await api('/api/leads/' + x.lead + '/convert', {});
        await save('/api/orders', { offerId: x.id });
      }),
    );
}
function outbox16() {
  const { messages: m, queue, bills } = data.studio;
  view.innerHTML =
    box(
      'Pesan operasional',
      '<p>Variabel {{nama}}, {{judul}}, {{pesan}}, {{portal}}. Hindari memasukkan informasi sensitif.</p>' +
        area('mail16', 'Email', m.mailketing || 'Halo {{nama}}, {{judul}}. Buka {{portal}}') +
        area('wa16', 'WhatsApp', m.starsender || 'Halo {{nama}}, {{judul}}. Buka {{portal}}') +
        input('delay16', 'Tunda pengiriman (menit)', m.delay || 0, 'number') +
        button('messageSave', 'Simpan template'),
    ) +
    box(
      'Antrean notifikasi',
      table(
        ['ID pengguna', 'Kanal', 'Status', 'Percobaan', ''],
        queue.map((x) => [
          x.uid,
          esc(x.channel),
          esc(x.state),
          x.attempts,
          x.state === 'failed' ? button('retry' + x.id, 'Kirim lagi') : '',
        ]),
      ),
    ) +
    box(
      'Rekonsiliasi Doit',
      table(
        ['Referensi', 'Mode', 'Nilai', 'Status', ''],
        bills.map((x, i) => [
          esc(x.ref),
          esc(x.mode),
          money(x.amount),
          esc(x.state),
          x.state === 'pending' ? button('recon' + i, 'Periksa ke penyedia') : '',
        ]),
      ),
    );
  bind('messageSave', () =>
    save('messages', {
      mailketing: value('mail16'),
      starsender: value('wa16'),
      delay: num16('delay16'),
    }),
  );
  queue
    .filter((x) => x.state === 'failed')
    .forEach((x) => bind('retry' + x.id, () => save('retry', { id: x.id })));
  bills.forEach((x, i) => {
    if (x.state === 'pending') bind('recon' + i, () => save('reconcile', { ref: x.ref }));
  });
}
function calendar16() {
  const list = data.studio.calendar;
  view.innerHTML =
    box(
      'Kalender tenggat',
      input('month16', 'Bulan', date16().slice(0, 7), 'month') + '<div id="agenda16"></div>',
    ) +
    box(
      'Pesanan aktif',
      table(
        ['Pesanan', 'PIC', 'Tenggat', 'Status'],
        list.map((x) => [esc(x.code), esc(x.name), esc(x.due_at), esc(x.status)]),
      ),
    );
  (el('month16').onchange = () => {
    const month = value('month16');
    if (!month) return;
    const [y, m] = month.split('-').map(Number);
    el('agenda16').innerHTML =
      '<div class="calendar16">' +
      ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((x) => '<b>' + x + '</b>').join('') +
      '<span></span>'.repeat((new Date(y, m - 1, 1).getDay() + 6) % 7) +
      Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => {
        const day = month + '-' + String(i + 1).padStart(2, '0');
        return (
          '<div>' +
          String(i + 1) +
          list
            .filter((x) => x.due_at === day)
            .map((x) => '<p class="' + (day < date16() ? 'late16' : '') + '">' + esc(x.code) + '</p>')
            .join('') +
          '</div>'
        );
      }).join('') +
      '</div>';
  })();
}
async function metrics16() {
  view.innerHTML =
    box(
      'Laporan operasional',
      '<div class="grid">' +
        input('start16', 'Mulai', date16(-365), 'date') +
        input('end16', 'Sampai', date16(), 'date') +
        '</div><div class="row">' +
        button('filter16', 'Tampilkan') +
        button('excel16', 'Excel') +
        button('pdf16', 'Cetak / PDF') +
        '</div>',
    ) + '<div id="result16"></div>';
  const titles = {
    sales: 'Nilai pesanan',
    margin: 'Margin kotor layanan selesai',
    cash: 'Arus kas jurnal',
    leads: 'Konversi per sumber',
  };
  let rows;
  async function filter() {
    rows = await api('metrics?start=' + value('start16') + '&end=' + value('end16'));
    if (!el('result16')) return;
    el('result16').innerHTML = Object.entries(rows)
      .map(([k, arr]) => {
        const max = Math.max(1, ...arr.map((x) => x.nilai || 0));
        const bars =
          k === 'sales'
            ? arr
                .map(
                  (x) =>
                    '<div class="bar16"><b>' +
                    esc(x.bulan) +
                    '</b><meter value="' +
                    x.nilai +
                    '" max="' +
                    max +
                    '"></meter>' +
                    money(x.nilai) +
                    '</div>',
                )
                .join('')
            : '';
        return box(
          titles[k],
          bars +
            table(
              Object.keys(arr[0] || {}),
              arr.map((x) => Object.values(x).map(esc)),
            ),
        );
      })
      .join('');
  }
  bind('filter16', filter);
  bind('pdf16', () => window.print());
  bind('excel16', async () => {
    const book = new ExcelJS.Workbook();
    for (const [k, arr] of Object.entries(rows)) {
      const sheet = book.addWorksheet(titles[k]);
      sheet.addRow(Object.keys(arr[0] || {}));
      arr.forEach((x) => sheet.addRow(Object.values(x)));
      sheet.columns.forEach((c) => (c.width = 24));
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
    a.download = 'Laporan.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  await filter();
}
function pageTables16() {
  for (const tbl of view.querySelectorAll('table')) {
    const rows = [...tbl.tBodies[0].rows];
    if (rows.length <= 12 || tbl.dataset.paged) continue;
    tbl.dataset.paged = '1';
    const bar = document.createElement('div');
    bar.className = 'row';
    bar.innerHTML =
      '<input type="search" placeholder="Cari dalam tabel" aria-label="Cari dalam tabel"><button>←</button><output></output><button>→</button>';
    tbl.before(bar);
    const [search, prev, label, next] = bar.children;
    let page = 0;
    function render() {
      const found = rows.filter((x) => x.textContent.toLowerCase().includes(search.value.toLowerCase()));
      const current = new Set(found.slice(12 * page, 12 * page + 12));
      rows.forEach((x) => (x.hidden = !current.has(x)));
      prev.disabled = !page;
      next.disabled = (page + 1) * 12 >= found.length;
      label.textContent =
        page + 1 + ' / ' + Math.max(1, Math.ceil(found.length / 12)) + ' · ' + found.length + ' baris';
    }
    search.oninput = () => {
      page = 0;
      render();
    };
    prev.onclick = () => {
      page--;
      render();
    };
    next.onclick = () => {
      page++;
      render();
    };
    render();
  }
}
