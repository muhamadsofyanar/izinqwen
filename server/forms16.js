'use strict';
const { db, now } = require('./db'),
  { check, read, one, all, run, guard } = require('./core16'),
  crypto = require('node:crypto');
function parse(raw) {
  const [label, type = 'text', list = ''] = raw.split('|').map((v) => v.trim()),
    options = list
      .split(';')
      .map((v) => v.trim())
      .filter(Boolean);
  check(
    label &&
      ['text', 'date', 'select', 'check', 'file', 'email', 'number'].includes(type) &&
      (type !== 'select' || options.length > 1),
    'Periksa jenis dan pilihan pada ' + label,
  );
  return { label, type, options };
}
function schema(rows) {
  const labels = rows.map((x) => parse(x).label);
  check(new Set(labels).size === labels.length, 'Label ganda');
}
function submit(u, b, f) {
  guard('forms');
  const rows = JSON.parse(f.fields);
  check(
    rows.length && JSON.stringify(rows) === JSON.stringify(b.labels) && b.answers.length === rows.length,
    'Formulir berubah. Muat ulang.',
  );
  const files = [];
  const pairs = rows.map((raw, i) => {
    const { label, type, options } = parse(raw);
    let x = b.answers[i];
    check(typeof x === 'string' && x.trim() && !/[\x00-\x1f]/.test(x), 'Isian wajib ' + label);
    if (type === 'file') {
      const bytes = Buffer.from(x, 'base64'),
        sig = bytes.subarray(0, 8).toString('hex');
      const mime = sig.startsWith('255044462d')
        ? 'application/pdf'
        : sig.startsWith('ffd8ff')
          ? 'image/jpeg'
          : sig === '89504e470d0a1a0a'
            ? 'image/png'
            : null;
      check(mime && bytes.length <= 1048576, 'Gunakan PDF/JPG/PNG hingga 1 MiB');
      files.push({ i, mime, bytes });
      x = 'Lampiran ' + (i + 1) + ' · ' + mime;
    }
    check(x.length <= 500, label);
    if (type === 'select') check(options.includes(x), label);
    if (type === 'check') check(x === 'Ya', label);
    if (type === 'email') check(/^[^\s@]+@[^\s@]+\.\S+$/.test(x), label);
    if (type === 'number') check(Number.isFinite(Number(x)), label);
    if (type === 'date')
      check(
        /^\d{4}-\d\d-\d\d$/.test(x) &&
          Number.isFinite(Date.parse(x)) &&
          new Date(x).toISOString().startsWith(x),
        label,
      );
    return [label, x];
  });
  db.transaction(() => {
    const id = run(
      'INSERT INTO v15_submissions(uid,service,title,answers,at,token) VALUES(?,?,?,?,?,?)',
      u.id,
      b.id,
      f.name,
      JSON.stringify(pairs),
      now(),
      crypto.randomBytes(24).toString('hex'),
    ).lastInsertRowid;
    for (const a of files)
      run('INSERT INTO ih16_files(submission,idx,mime,bytes) VALUES(?,?,?,?)', id, a.i, a.mime, a.bytes);
    const template = read('letter-' + b.id).text;
    if (template) {
      const values = new Map([
        ...pairs,
        ['layanan', f.name],
        ['nomor', String(id)],
        ['tanggal', now().slice(0, 10)],
      ]);
      const body = template.replace(/{{([^{}]+)}}/g, (_, key) => {
        check(values.has(key.trim()), 'Variabel tidak terdaftar ' + key);
        return values.get(key.trim());
      });
      run('INSERT INTO ih16_letters VALUES(?,?)', id, body);
    }
    require('./lib').notifyRoles(['owner'], 'Formulir baru', f.name, '/pusat');
  })();
}
function routes({ get, post }) {
  post('/letter', 'owner', (req, res, u, b) => {
    const f = one('SELECT fields FROM v15_forms WHERE service=?', b.id);
    check(f && typeof b.text === 'string' && b.text.length <= 8000, 'Simpan formulir terlebih dahulu');
    const valid = ['layanan', 'nomor', 'tanggal', ...JSON.parse(f.fields).map((x) => parse(x).label)];
    for (const [, key] of b.text.matchAll(/{{([^{}]+)}}/g))
      check(valid.includes(key.trim()), 'Periksa variabel ' + key);
    require('./core16').write('letter-' + b.id, { text: b.text }, u.id);
  });
  get('/attachment/:id', 'user', (req, res, u) => {
    const row = one(
      'SELECT f.* FROM ih16_files f JOIN v15_submissions s ON s.id=f.submission WHERE f.id=? AND (s.uid=? OR ?)',
      req.params.id,
      u.id,
      u.role === 'owner',
    );
    check(row, 'Tidak ditemukan', 404);
    res
      .attachment('Lampiran-' + row.id + '.' + row.mime.split('/')[1])
      .type(row.mime)
      .send(Buffer.from(row.bytes));
  });
}
module.exports = { parse, schema, submit, routes };
