'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const {
  db,
  now,
  today,
  addDays,
  DATA_DIR,
  STORAGE_DIR,
  getSetting,
  setSetting,
  isApproved,
} = require('./db');
const L = require('./lib'),
  channels = require('./integrations');
const sql = (q) => db.prepare(q),
  all = (q, ...a) => sql(q).all(...a),
  one = (q, ...a) => sql(q).get(...a),
  run = (q, ...a) => sql(q).run(...a);
function migrate() {
  db.transaction(() => db.exec(fs.readFileSync(path.join(__dirname, 'migrations/015.sql'), 'utf8')))();
}
function check(ok, message = 'Data tidak valid', status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const settings = () => JSON.parse(one('SELECT body FROM v15_config')?.body || '{}');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const account = (id) => one('SELECT * FROM v15_account WHERE uid=?', id) || {};
function issue(u, purpose) {
  check(channels.config('mailketing').enabled, 'Email belum diaktifkan', 503);
  const code = String(crypto.randomInt(10000000, 100000000));
  run(
    'INSERT OR REPLACE INTO v15_codes VALUES(?,?,?,?,0)',
    u.id,
    purpose,
    hash(code),
    Date.now() + 300000,
  );
  channels
    .send(
      'mailketing',
      channels.config('mailketing'),
      u.email,
      'Kode ' + purpose,
      u.id,
      'Kode ' + purpose + ' Anda ' + code + '. Berlaku 5 menit. Jangan bagikan kode ini.',
    )
    .catch(() => {});
}
function verify(id, purpose, code) {
  const row = one('SELECT * FROM v15_codes WHERE uid=? AND purpose=?', id, purpose);
  if (!row || row.expires < Date.now() || row.tries >= 5) return false;
  if (row.digest !== hash(String(code))) {
    run('UPDATE v15_codes SET tries=tries+1 WHERE uid=? AND purpose=?', id, purpose);
    return false;
  }
  run('DELETE FROM v15_codes WHERE uid=? AND purpose=?', id, purpose);
  return true;
}
function second(u, req, res) {
  const auth = require('./ops16').second(u, req, res);
  if (auth !== null) return auth;
  if (!account(u.id).second) return false;
  if (!req.body.otp) {
    const prev = one("SELECT expires FROM v15_codes WHERE uid=? AND purpose='login'", u.id);
    if (!prev || prev.expires < Date.now() + 240000) issue(u, 'login');
    res.status(401).json({ error: 'Masukkan kode login dari email. Periksa spam jika perlu.' });
    return true;
  }
  if (verify(u.id, 'login', req.body.otp)) return false;
  res.status(401).json({ error: 'Kode salah atau kedaluwarsa.' });
  return true;
}
const tiers = ['Silver', 'Gold', 'Platinum'];
function price(pid, s) {
  return (
    one('SELECT price FROM partner_prices WHERE partner_id=? AND service_id=?', pid, s.id)?.price ??
    one(
      'SELECT v.price FROM v15_prices v JOIN partners p ON p.tier=v.tier COLLATE NOCASE WHERE p.id=? AND v.service=?',
      pid,
      s.id,
    )?.price ??
    s.partner_default ??
    s.price
  );
}
const recycle = ['clients', 'partners', 'services', 'vendors', 'leads', 'documents', 'orders'];
const tables = {
  clients: ['code', 'name', 'phone', 'email', 'address'],
  partners: ['code', 'name', 'pic', 'phone', 'email', 'tier', 'model'],
  vendors: ['name', 'kind', 'phone', 'notes'],
  leads: ['name', 'phone', 'email', 'source', 'notes'],
  prices: ['code', 'tier', 'price'],
};
function transfer(type, rows) {
  check(Object.hasOwn(tables, type));
  const cols = tables[type];
  if (!rows)
    return type === 'prices'
      ? all('SELECT s.code,v.tier,v.price FROM v15_prices v JOIN services s ON s.id=v.service')
      : all('SELECT ' + cols.join(',') + ' FROM ' + type + ' WHERE archived=0');
  check(Array.isArray(rows) && rows.length > 0 && rows.length <= 500);
  const seen = new Set();
  db.transaction(() =>
    rows.forEach((r, i) => {
      const x = Object.fromEntries(cols.map((k) => [k, String(r[k] ?? '').trim()]));
      const valid = (v, msg) => check(v, 'Baris ' + (i + 2) + ' — ' + msg);
      valid(
        Object.values(x).every((v) => v.length <= 500 && !/[<>\x00-\x1f]/.test(v)),
        'teks tidak valid',
      );
      if ('code' in x) valid(/^[\w/-]{1,60}$/.test(x.code), 'kode');
      if (type === 'prices') {
        const s = one('SELECT * FROM services WHERE code=? AND archived=0', x.code);
        const keyPrice = x.code + '|' + x.tier;
        valid(!seen.has(keyPrice), 'harga tingkat ganda');
        seen.add(keyPrice);
        valid(
          s && tiers.includes(x.tier) && /^\d+$/.test(x.price) && +x.price > 0 && +x.price <= s.minimum,
          'periksa layanan, tingkat dan harga',
        );
        run('INSERT OR REPLACE INTO v15_prices VALUES(?,?,?)', s.id, x.tier, +x.price);
        return;
      }
      valid(x.name && x.name.length <= 150, 'nama');
      valid(!x.email || /^[^\s@]+@[^\s@]+\.\S+$/.test(x.email), 'email');
      valid(!x.phone || /^\+?[0-9 -]{7,20}$/.test(x.phone), 'telepon');
      if (type === 'partners')
        valid(
          [...tiers, 'Bronze'].includes(x.tier) && ['komisi', 'reseller'].includes(x.model),
          'tingkat atau model',
        );
      const key = x.code ? 'code' : 'name';
      valid(!one('SELECT 1 FROM ' + type + ' WHERE ' + key + '=? COLLATE NOCASE', x[key]), 'duplikat');
      const fields = [...cols],
        args = Object.values(x);
      if (type !== 'vendors') {
        fields.push('created_at');
        args.push(now());
      }
      if (type === 'leads') {
        fields.push('status');
        args.push('lead_baru');
      }
      run(
        'INSERT INTO ' + type + '(' + fields.join(',') + ') VALUES(' + fields.map(() => '?') + ')',
        ...args,
      );
    }),
  )();
  return rows.length;
}
function reminders() {
  for (const d of all(
    "SELECT d.id,d.expires_at,u.id uid FROM documents d JOIN users u ON (u.role='owner' OR (u.role='klien' AND u.client_id=d.client_id AND d.rel_client=1)) WHERE d.archived=0 AND u.active=1 AND d.expires_at BETWEEN ? AND ?",
    today(),
    addDays(today(), 30),
  )) {
    db.transaction(() => {
      if (run('INSERT OR IGNORE INTO v15_alerts VALUES(?,?,?)', d.id, d.expires_at, d.uid).changes)
        L.notify(
          d.uid,
          'Izin berakhir ' + d.expires_at,
          'Periksa dokumen dan jadwal perpanjangan.',
          '/app',
        );
    })();
  }
}
function commissions(pid) {
  if (!isApproved('T5.20')) return [];
  return all(
    `SELECT o.id,o.code,m.partner,o.total,m.rate,p.amount,p.at FROM orders o JOIN v15_rates m ON m.oid=o.id LEFT JOIN v15_payouts p ON p.oid=o.id
 WHERE o.status='completed' AND o.archived=0 AND (? IS NULL OR m.partner=?)
 AND EXISTS(SELECT 1 FROM invoices i WHERE i.order_id=o.id AND i.status='paid')
 AND NOT EXISTS(SELECT 1 FROM invoices i WHERE i.order_id=o.id AND i.status NOT IN ('paid','void'))`,
    pid,
    pid,
  ).map((r) => ({ ...r, amount: r.amount ?? Math.floor((r.total * r.rate) / 100) }));
}
const backupRoot = process.env.BACKUP_DIR || path.resolve('backups');
let busy = false;
async function backup() {
  check(!busy, 'Backup sedang berjalan', 409);
  busy = true;
  try {
    const dir = await require('./backup12')(DATA_DIR, STORAGE_DIR, backupRoot);
    await require('./v16').archive(dir);
    return path.basename(dir);
  } finally {
    busy = false;
  }
}
function jobs() {
  let last = one("SELECT day FROM v15_job WHERE name='backup'")?.day;
  function tick() {
    try {
      reminders();
      const hour = Number(settings().backupHour);
      if (settings().backupHour !== '' && hour === new Date().getUTCHours() && last !== today()) {
        last = today();
        backup()
          .then((folder) => run("INSERT OR REPLACE INTO v15_job VALUES('backup',?,?)", last, folder))
          .catch((e) => {
            console.error(e.message);
            last = '';
          });
      }
    } catch (e) {
      console.error(e.message);
    }
  }
  setInterval(tick, 1800000).unref();
  tick();
}
module.exports = {
  migrate,
  second,
  price,
  settings,
  transfer,
  reminders,
  commissions,
  verify,
  issue,
  install,
};
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function install(app) {
  migrate();
  const prefix = '/api/v15',
    cooldown = new Map();
  app.use((req, res, next) => {
    const u = req.user,
      p = req.path.toLowerCase().replace(/\/+$/, '');
    if (
      p.startsWith('/api/') &&
      req.headers?.['sec-fetch-site'] === 'cross-site' &&
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method)
    )
      return res.status(403).json({ error: 'Permintaan lintas situs' });
    if (p.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    if (
      settings().maintenance &&
      u?.role !== 'owner' &&
      !/^\/(healthz|login(?:\.html)?|identitas-logo|503|css\/.*|js\/.*|brand\/.*|api\/auth\/.*|api\/me)$/.test(
        p,
      )
    ) {
      return p.startsWith('/api/')
        ? res.status(503).json({ error: 'Pemeliharaan' })
        : res.status(503).sendFile(path.resolve(__dirname, '../public/503.html'));
    }
    if (u && u.role !== 'owner' && p.startsWith('/api/') && !p.startsWith('/api/auth/')) {
      const denied = JSON.parse(account(u.id).denied || '[]');
      if (
        require('./ops16').denied(u, p, req.method) ||
        denied.includes(p.split('/')[2]) ||
        (denied.includes('readonly') &&
          req.method !== 'GET' &&
          !['/api/v15/others', '/api/v15/logout', '/api/v15/verify'].includes(p))
      )
        return res.status(403).json({ error: 'Dibatasi pemilik' });
    }
    next();
  });
  const route = (method, url, scope, fn) =>
    app[method](prefix + url, async (req, res, next) => {
      try {
        const u = req.user,
          b = req.body || {};
        if (scope)
          check(
            (u && [scope, 'owner'].includes(u.role)) || (u && scope === 'user'),
            'Akses ditolak',
            403,
          );
        if (method === 'post') check(req.is('application/json'), 'Kirim JSON', 415);
        const data = await fn(req, res, u, b);
        if (!res.headersSent) {
          if (method === 'post' && u) L.audit(req, 'v15' + url, 'users', u.id, {});
          res.json(data ?? { ok: true });
        }
      } catch (e) {
        next(e);
      }
    });
  const post = (...a) => route('post', ...a),
    get = (...a) => route('get', ...a);
  function limit(key) {
    const t = Date.now();
    if (cooldown.size > 5000) for (const [k, v] of cooldown) if (v < t) cooldown.delete(k);
    check((cooldown.get(key) || 0) < t, 'Tunggu satu menit', 429);
    cooldown.set(key, t + 60000);
  }
  post('/forgot', null, (req, res, u, b) => {
    limit('forgot' + req.ip);
    const user = one(
      "SELECT * FROM users WHERE active=1 AND role!='owner' AND email=?",
      String(b.email).trim().toLowerCase(),
    );
    const c = channels.config('mailketing');
    if (user && c.enabled) {
      const token = crypto.randomBytes(24).toString('hex');
      run('INSERT OR REPLACE INTO recovery9 VALUES(?,?,?)', user.id, hash(token), Date.now() + 900000);
      channels
        .send(
          'mailketing',
          c,
          user.email,
          'Pemulihan akun',
          user.id,
          'Kode pemulihan 15 menit: ' + token,
        )
        .catch(() => {});
    }
  });
  post('/verify', 'user', (req, res, u, b) => {
    if (!b.code) {
      limit('verify' + u.id);
      issue(u, 'verifikasi');
      return;
    }
    if (b.second) check(channels.config('mailketing').enabled, 'Aktifkan Mailketing');
    check(verify(u.id, 'verifikasi', b.code), 'Kode tidak berlaku');
    run(
      'INSERT INTO v15_account(uid,verified,second) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET verified=excluded.verified,second=excluded.second',
      u.id,
      u.email,
      b.second === true,
    );
  });
  post('/others', 'user', (req, res, u) => {
    run('DELETE FROM sessions WHERE user_id=? AND sid<>?', u.id, req.cookies.ih_sid);
  });
  post('/logout', 'user', (req, res, u) => {
    run('DELETE FROM sessions WHERE user_id=?', u.id);
    res.clearCookie('ih_sid', { path: '/' });
  });
  get('/home', 'user', (req, res, u) => {
    const owner = u.role === 'owner',
      a = account(u.id);
    const data = {
      version: '16.0.0',
      role: u.role,
      email: u.email,
      verified: a.verified === u.email,
      second: !!a.second,
      sessions: all(
        'SELECT created_at,expires,sid=? current FROM sessions WHERE user_id=? AND expires>?',
        req.cookies?.ih_sid,
        u.id,
        Date.now(),
      ),
      history: all(
        "SELECT at,action,ip FROM audit WHERE user_id=? AND action IN ('login','logout','login_failed','v15/logout') ORDER BY id DESC LIMIT 20",
        u.id,
      ),
      services: all(
        'SELECT s.id,s.name,s.price,f.fields FROM services s LEFT JOIN v15_forms f ON f.service=s.id WHERE s.active=1 AND s.archived=0',
      ),
      submissions: all(
        'SELECT id,title,at FROM v15_submissions WHERE uid=? OR ? ORDER BY id DESC LIMIT 200',
        u.id,
        owner,
      ),
    };
    if (u.role === 'mitra') {
      data.ref = one('SELECT code FROM partners WHERE id=?', u.partner_id)?.code;
      if (u.partner_id) data.commissions = commissions(u.partner_id);
    }
    if (owner) {
      const disk = fs.statfsSync(DATA_DIR);
      data.lastBackup = one("SELECT day,folder FROM v15_job WHERE name='backup'");
      Object.assign(data, {
        config: {
          ...settings(),
          ...Object.fromEntries(
            ['brand_name', 'brand_address', 'brand_phone', 'brand_email'].map((k) => [
              k,
              getSetting(k, ''),
            ]),
          ),
        },
        disk: [disk.bavail * disk.bsize, disk.blocks * disk.bsize],
        users: all(
          "SELECT u.id,name,role,denied FROM users u LEFT JOIN v15_account a ON a.uid=u.id WHERE role IN ('admin','ops','docs','finance')",
        ),
        stats: all(
          "SELECT substr(ordered_at,1,7) bulan,count(*) pesanan,sum(total) nilai,sum(status='completed') selesai FROM orders WHERE archived=0 GROUP BY 1 ORDER BY 1 DESC LIMIT 12",
        ),
        texts: require('./text15').list(),
        prices: transfer('prices'),
        trash: all('SELECT * FROM v15_webtrash')
          .map((r) => ({ type: 'website', id: r.id, label: JSON.parse(r.body).title }))
          .concat(
            recycle.flatMap((t) =>
              all(
                'SELECT id,' +
                  (['orders', 'documents'].includes(t) ? (t === 'orders' ? 'code' : 'title') : 'name') +
                  ' label FROM ' +
                  t +
                  ' WHERE archived=1',
              ).map((x) => ({ ...x, type: t })),
            ),
          ),
        commissions: commissions(null),
        requirements: all(
          'SELECT id,code,name,minimum,requirements,workflow FROM services WHERE archived=0',
        ),
        tables,
      });
    }
    return data;
  });
  post('/access', 'owner', (req, res, u, b) => {
    check(
      Array.isArray(b.denied) && b.denied.every((x) => /^[a-z0-9_-]{1,32}$/.test(x)),
      'Gunakan nama grup API tanpa spasi',
    );
    check(one("SELECT id FROM users WHERE id=? AND role IN ('admin','ops','finance','docs')", b.uid));
    run(
      'INSERT INTO v15_account(uid,denied) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET denied=excluded.denied',
      b.uid,
      JSON.stringify(b.denied),
    );
  });
  post('/config', 'owner', (req, res, u, b) => {
    const c = { maintenance: b.maintenance === true };
    for (const k of [
      'brand_name',
      'brand_phone',
      'brand_address',
      'brand_email',
      'color',
      'banner',
      'footer',
      'nav',
      'og',
      'ga',
      'pixel',
      'voucher',
      'discount',
      'until',
      'backupHour',
      'commission',
    ]) {
      c[k] = String(b[k] ?? '').trim();
      check(c[k].length <= 500 && !/[<>]/.test(c[k]), k);
    }
    check(
      !Number(c.commission) || isApproved('T5.20'),
      'Selesaikan keputusan T5.20 di Pengaturan Owner',
      403,
    );
    check(
      !c.nav || c.nav.split('\n').every((row) => /^[^|]+\|\s*(?:#|\/(?!\/))[\w/?#=&-]*\s*$/.test(row)),
      'Periksa format navigasi, misalnya Layanan|#layanan',
    );
    check(
      !c.voucher || !one('SELECT code FROM ih16_promos WHERE code=?', c.voucher),
      'Kode sudah dipakai',
    );
    check(!c.brand_phone || /^62[0-9]{8,13}$/.test(c.brand_phone), 'Nomor WhatsApp');
    for (const k of ['discount', 'commission']) check(/^\d{0,3}$/.test(c[k]) && +c[k] <= 100, k);
    check(!c.color || /^#[a-f\d]{6}$/i.test(c.color), 'Warna heksadesimal');
    check(!c.ga || /^G-[A-Z0-9]+$/.test(c.ga), 'ID Analytics');
    check(!c.pixel || /^\d+$/.test(c.pixel), 'ID Pixel');
    check(!c.og || /^https:\/\/[^\s"]+$/.test(c.og), 'URL gambar HTTPS');
    check(!c.backupHour || (/^\d{1,2}$/.test(c.backupHour) && +c.backupHour < 24), 'Jam UTC 0–23');
    check(!c.voucher || /^\d{4}-\d{2}-\d{2}$/.test(c.until), 'Batas promo');
    db.transaction(() => {
      for (const k of Object.keys(c)) if (k.startsWith('brand_')) setSetting(k, c[k]);
      run('INSERT OR REPLACE INTO v15_config VALUES(1,?)', JSON.stringify(c));
    })();
  });
  post('/backup', 'owner', async () => ({ folder: await backup() }));
  post('/texts', 'owner', (req, res, u, b) => require('./text15').save(b.rows));
  post('/restore', 'owner', (req, res, u, b) => {
    if (b.type === 'website') {
      db.transaction(() => {
        const x = one('SELECT * FROM v15_webtrash WHERE id=?', b.id);
        check(x);
        if (one('SELECT 1 FROM web_content WHERE id=?', x.original))
          run('INSERT INTO web_content(body,published) VALUES(?,0)', x.body);
        else run('INSERT INTO web_content VALUES(?,?,0)', x.original, x.body);
        run('DELETE FROM v15_webtrash WHERE id=?', b.id);
      })();
      return;
    }
    check(recycle.includes(b.type));
    check(run('UPDATE ' + b.type + ' SET archived=0 WHERE id=? AND archived=1', b.id).changes);
  });
  post('/payout', 'owner', (req, res, u, b) => {
    check(isApproved('T5.20'), 'Periksa keputusan T5.20', 403);
    const row = commissions(null).find(
      (x) => x.id === b.id && !x.at && x.amount > 0 && x.amount === b.amount,
    );
    check(row, 'Periksa pembayaran dan nilai');
    const request = one('SELECT * FROM ih16_requests WHERE oid=?', row.id);
    check(
      !request || (request.status === 'approved' && request.amount === row.amount),
      'Perlu persetujuan pencairan',
    );
    run('INSERT INTO v15_payouts VALUES(?,?,?,?,?)', row.id, row.partner, row.amount, now(), u.id);
    run("UPDATE ih16_requests SET status='paid' WHERE oid=?", row.id);
  });
  post('/price', 'owner', (req, res, u, b) => {
    const s = one('SELECT * FROM services WHERE id=? AND archived=0', b.id);
    check(s);
    db.transaction(() => {
      for (const tier of tiers) {
        const price = b[tier];
        if (price === '') run('DELETE FROM v15_prices WHERE service=? AND tier=?', s.id, tier);
        else {
          check(
            /^\d+$/.test(price) && Number(price) > 0 && Number(price) <= s.minimum,
            'Harga harus positif dan tidak melebihi minimum',
          );
          run('INSERT OR REPLACE INTO v15_prices VALUES(?,?,?)', s.id, tier, Number(price));
        }
      }
    })();
  });
  post('/builder', 'owner', (req, res, u, b) => {
    check(one('SELECT 1 FROM services WHERE id=?', b.id));
    for (const arr of [b.fields, b.checklist])
      check(
        Array.isArray(arr) &&
          arr.length <= 40 &&
          new Set(arr).size === arr.length &&
          arr.every((x) => typeof x === 'string' && x.trim() && x.length <= 100 && !/[<>]/.test(x)),
      );
    db.transaction(() => {
      require('./forms16').schema(b.fields);
      if (b.workflow !== undefined) {
        check(
          Array.isArray(b.workflow) && b.workflow.length > 0 && b.workflow.length <= 80,
          'Isi alur layanan',
        );
        let previous = 0;
        const flow = b.workflow.map((line) => {
          const [group, kind, name] = String(line)
              .split('|')
              .map((x) => x.trim()),
            grp = Number(group);
          check(
            Number.isInteger(grp) &&
              grp >= 1 &&
              grp >= previous &&
              grp <= previous + 1 &&
              ['internal', 'qa', 'third', 'client'].includes(kind) &&
              name &&
              name.length <= 160 &&
              !/[<>]/.test(name),
            'Periksa urutan, tipe dan nama tahap',
          );
          previous = grp;
          return { grp, kind, name };
        });
        run('UPDATE services SET workflow=? WHERE id=?', JSON.stringify(flow), b.id);
      }
      const letter = require('./core16').read('letter-' + b.id).text;
      if (letter)
        for (const [, k] of letter.matchAll(/{{([^{}]+)}}/g))
          check(
            [
              'layanan',
              'nomor',
              'tanggal',
              ...b.fields.map((x) => require('./forms16').parse(x).label),
            ].includes(k.trim()),
            'Sesuaikan template surat sebelum mengganti label',
          );
      run('INSERT OR REPLACE INTO v15_forms VALUES(?,?)', b.id, JSON.stringify(b.fields));
      const old = JSON.parse(one('SELECT requirements FROM services WHERE id=?', b.id).requirements);
      run(
        'UPDATE services SET requirements=? WHERE id=?',
        JSON.stringify(
          b.checklist.map(
            (label) =>
              old.find((x) => x.label === label) || {
                key: crypto.randomUUID(),
                label,
                kind: 'field',
                required: true,
              },
          ),
        ),
        b.id,
      );
    })();
  });
  post('/submit', 'user', (req, res, u, b) => {
    const f = one(
      'SELECT name,fields FROM services JOIN v15_forms ON service=id WHERE id=? AND active=1 AND archived=0',
      b.id,
    );
    check(f && Array.isArray(b.answers));
    require('./forms16').submit(u, b, f);
  });
  get('/file/:id/:format', 'user', (req, res, u) => {
    const d = one(
      'SELECT * FROM v15_submissions WHERE id=? AND (uid=? OR ?)',
      req.params.id,
      u.id,
      u.role === 'owner',
    );
    check(d, 'Tidak ditemukan', 404);
    return require('./generate15')(d, req.params.format, res);
  });
  get('/check/:token', null, (req) => {
    const d = one('SELECT id,title,at FROM v15_submissions WHERE token=?', req.params.token);
    check(d, 'Tidak ditemukan', 404);
    return d;
  });
  get('/export/:type', 'owner', (req) => {
    const t = req.params.type;
    if (t === 'services')
      return all(
        'SELECT code kode,name nama,category kategori,price publik,minimum,partner_default mitra,cost hpp,duration_days hari,description deskripsi,rate_note catatan,workflow,requirements FROM services WHERE archived=0',
      ).map(({ workflow, requirements, ...s }) => {
        const find = (obj, val) => Object.keys(obj).find((k) => JSON.stringify(obj[k]) === val);
        return {
          ...s,
          alur: find(require('./db').WF, workflow) || 'khusus',
          syarat: requirements === '[]' ? 'kosong' : find(require('./db').REQ, requirements) || 'khusus',
          populer: getSetting('featured_services', '').split(',').includes(s.kode) ? 1 : 0,
        };
      });
    if (t === 'website')
      return all('SELECT body,published FROM web_content').map((r) => {
        const x = JSON.parse(r.body);
        return {
          jenis: x.kind,
          kode: x.code,
          judul: x.title,
          isi: x.result,
          harga: x.price,
          kota: x.city,
          provinsi: x.province,
          tahun: x.year,
          tayang: r.published,
        };
      });
    if (['orders', 'invoices', 'payments', 'documents', 'expenses'].includes(t))
      return all('SELECT * FROM ' + t);
    return transfer(t);
  });
  post('/import', 'owner', (req, res, u, b) => {
    check(isApproved('MIGRASI'), 'Selesaikan keputusan MIGRASI di Pengaturan Owner', 403);
    return { count: transfer(b.type, b.rows) };
  });
  post('/quote', null, (req, res, u, b) => {
    const s = one('SELECT price,minimum FROM services WHERE id=? AND active=1 AND archived=0', b.id),
      c = require('./ops16').promo(b.voucher, [{ service_id: b.id }]);
    check(s?.price > 0, 'Hubungi tim untuk penawaran');
    const valid = c.voucher && c.until >= today() && c.voucher === b.voucher;
    check(!b.voucher || valid, 'Voucher tidak berlaku');
    return {
      total: Math.max(s.minimum || 1, s.price - Math.floor((s.price * (valid ? +c.discount : 0)) / 100)),
    };
  });
  require('./v16').install({ app, get, post, commissions });
  jobs();
}
module.exports.decorate = (html, item) => {
  html = require('./text15').render(html);
  const c = settings(),
    brand = esc(getSetting('brand_name', 'Praktisi Izin Hukum'));
  const nav = (c.nav || '')
    .split('\n')
    .map((row) => {
      const [label, url] = row.split('|').map((x) => x.trim());
      return label && /^(?:#|\/(?!\/))[\w/?#=&-]*$/.test(url)
        ? '<a href="' + esc(url) + '">' + esc(label) + '</a>'
        : '';
    })
    .join('');
  if (nav)
    html = html.replace(
      /<nav class="nav-links">[\s\S]*?<\/nav>/,
      () => '<nav class="nav-links">' + nav + '</nav>',
    );
  if (c.brand_name)
    html = html
      .replaceAll('Praktisi<br>Izin Hukum', () => brand)
      .replace(' | Praktisi Izin Hukum</title>', () => ' | ' + brand + '</title>');
  if (c.og)
    html = html.replace(
      /<meta property="og:image"[^>]*>/,
      () => '<meta property="og:image" content="' + esc(c.og) + '">',
    );
  const head =
    '<link rel="manifest" href="/manifest.webmanifest"><script defer src="/js/extra15.js"></script>' +
    (c.color
      ? '<style>body.public .btn.gold,body.public .pih-banner{background:' +
        c.color +
        '!important;color:white}</style>'
      : '') +
    '<style>.pih-banner{padding:12px;background:#17394a;color:white;text-align:center}.pih-calc{margin:auto;padding:30px 6%;max-width:1200px}.pih-calc>*{margin:5px;padding:10px;max-width:95%}</style>';
  const banner = c.banner ? '<div class="pih-banner">' + esc(c.banner) + '</div>' : '';
  const article =
    item && ['Wilayah', 'Artikel'].includes(item.kind)
      ? '<article id="seo15" class="pih-calc"><h2>' +
        esc(item.title) +
        '</h2><p>' +
        esc(item.result) +
        '</p></article>'
      : '';
  const calc =
    '<section class="pih-calc" id="biaya" data-ga="' +
    esc(c.ga) +
    '" data-pixel="' +
    esc(c.pixel) +
    '"><h2>Hitung biaya legalitas</h2><select aria-label="Layanan" id="svc15"></select><input aria-label="Voucher" placeholder="Kode voucher" id="promo15"><button class="btn gold" id="quote15">Hitung biaya</button><output aria-live="polite" id="total15"></output></section>';
  return html
    .replace('</head>', () => head + '</head>')
    .replace('<main id="top">', () => '<main id="top">' + banner + article)
    .replace('</main>', () => calc + '</main>')
    .replace('</footer>', () => '<p class="pih-calc">' + esc(c.footer) + '</p></footer>');
};
