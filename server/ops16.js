'use strict';
const { one, all, run, read, write, check, str, failure, enabled, guard } = require('./core16');
const { db, today, now, addDays } = require('./db'),
  L = require('./lib'),
  C = require('./integrations');
const OTP = require('otpauth'),
  bcrypt = require('bcryptjs');
function totp(u, secret) {
  return new OTP.TOTP({ issuer: 'IzinHukum', label: u.email, secret });
}
function validOTP(u, secret, code) {
  if (!/^\d{6}$/.test(code)) return false;
  const t = totp(u, secret),
    timestamp = Date.now(),
    delta = t.validate({ token: String(code), timestamp, window: 1 });
  if (delta === null) return false;
  const n = Math.floor(timestamp / 30000) + delta;
  return !!run(
    'INSERT INTO ih16_counters VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET last=excluded.last WHERE last<excluded.last',
    u.id,
    n,
  ).changes;
}
function second(u, req, res) {
  const item = C.config('totp-' + u.id);
  if (!item.enabled) return null;
  if (validOTP(u, item.secret, req.body.otp)) return false;
  res.status(401).json({ error: 'Masukkan kode enam digit terbaru dari aplikasi authenticator.' });
  return true;
}
function enqueue(nid, uid, title) {
  if (!enabled('messages')) return;
  const config = read('messages'),
    user = one('SELECT * FROM users WHERE id=? AND active=1', uid);
  if (!user) return;
  const n = one('SELECT body FROM notifications WHERE id=?', nid);
  const values = {
    nama: user.name,
    judul: title,
    pesan: n?.body || '',
    portal: process.env.PUBLIC_URL || '',
  };
  for (const channel of ['starsender', 'mailketing']) {
    if (!C.config(channel).enabled) continue;
    const tpl = config[channel] || 'Halo {{nama}}, {{judul}}. Silakan buka portal {{portal}}';
    const body = tpl.replace(/{{(nama|judul|pesan|portal)}}/g, (_, k) => values[k]);
    run(
      'INSERT OR IGNORE INTO ih16_queue(nid,uid,channel,body,due) VALUES(?,?,?,?,?)',
      nid,
      uid,
      channel,
      body,
      Date.now() + 60000 * (config.delay || 0),
    );
  }
  setImmediate(() => drain().catch((e) => failure('queue', e)));
}
async function drain() {
  if (!enabled('messages')) return;
  for (const row of all(
    "SELECT * FROM ih16_queue WHERE state IN ('queued','retry') AND due<=? ORDER BY id LIMIT 20",
    Date.now(),
  )) {
    if (
      !run(
        "UPDATE ih16_queue SET state='sending',attempts=attempts+1 WHERE id=? AND state IN ('queued','retry')",
        row.id,
      ).changes
    )
      continue;
    try {
      const u = one('SELECT * FROM users WHERE id=? AND active=1', row.uid),
        c = C.config(row.channel);
      if (!u || !c.enabled) throw Error('Inactive');
      await C.send(
        row.channel,
        c,
        row.channel === 'mailketing' ? u.email : u.phone,
        'Pembaruan portal',
        u.id,
        row.body,
      );
      run("UPDATE ih16_queue SET state='sent',body='' WHERE id=?", row.id);
    } catch (e) {
      run(
        'UPDATE ih16_queue SET state=?,due=? WHERE id=?',
        row.attempts >= 3 ? 'failed' : 'retry',
        Date.now() + 60000 * 2 ** row.attempts,
        row.id,
      );
    }
  }
}
function promo(code, items) {
  if (!code) return {};
  guard('promo');
  const p = one('SELECT * FROM ih16_promos WHERE code=?', code);
  if (!p) return require('./v15').settings();
  const total = items.reduce(
    (a, x) => a + (one('SELECT price FROM services WHERE id=?', x.service_id)?.price || 0),
    0,
  );
  check(
    p.active &&
      p.until >= today() &&
      total >= p.minimum &&
      (!p.service || items.every((x) => +x.service_id === p.service)) &&
      (!p.quota || one('SELECT count(*) n FROM ih16_redemptions WHERE code=?', code).n < p.quota),
    'Voucher tidak berlaku atau kuota habis',
  );
  return { ...p, voucher: code };
}
function assign(oid) {
  const cfg = read('rules');
  if (!cfg.assign || !enabled('automation')) return;
  const pic = one(
    "SELECT u.id FROM users u LEFT JOIN orders o ON o.pic_id=u.id AND o.archived=0 AND o.status NOT IN ('completed','cancelled') WHERE u.active=1 AND u.role='ops' GROUP BY u.id ORDER BY count(o.id),u.id LIMIT 1",
  );
  if (pic) {
    run('UPDATE orders SET pic_id=? WHERE id=?', pic.id, oid);
    L.notify(
      pic.id,
      'Penugasan baru',
      one('SELECT code FROM orders WHERE id=?', oid).code,
      '#/admin/orders/' + oid,
    );
  }
}
function work() {
  if (!enabled('automation')) return;
  const cfg = read('rules');
  for (const c of all(
    'SELECT c.id,l.name FROM ih16_calls c JOIN leads l ON c.lead=l.id WHERE c.done=0 AND c.due<=? AND l.archived=0',
    today(),
  )) {
    L.notifyRoles(['owner', 'ops'], 'Tindak lanjut prospek', c.name, '#/admin/leads');
    run('UPDATE ih16_calls SET done=1 WHERE id=?', c.id);
  }
  if (cfg.gold && cfg.platinum)
    for (const p of all(
      "SELECT p.id,p.tier,sum(o.total) total FROM partners p JOIN orders o ON o.partner_id=p.id WHERE o.status='completed' AND o.archived=0 AND p.status='active' AND p.archived=0 GROUP BY p.id",
    )) {
      const tier = p.total >= cfg.platinum ? 'Platinum' : p.total >= cfg.gold ? 'Gold' : null;
      if (
        tier &&
        ['Silver', 'Gold', 'Platinum'].indexOf(tier) > ['Silver', 'Gold', 'Platinum'].indexOf(p.tier) &&
        ['Silver', 'Gold'].includes(p.tier)
      ) {
        run('UPDATE partners SET tier=? WHERE id=?', tier, p.id);
        L.audit(null, 'auto_tier', 'partners', p.id, { tier });
      }
    }
}
const rights = [
  'orders',
  'board',
  'clients',
  'documents',
  'leads',
  'invoices',
  'payments',
  'expenses',
  'vendors',
  'partners',
  'services',
  'reports',
  'web',
  'settings',
  'users',
  'integrations',
  'audit',
  'journal',
  'tasks',
];
function denied(u, p, method) {
  const r = one('SELECT body FROM ih16_rights WHERE uid=?', u.id);
  if (!r) return false;
  const group = p.split('/')[2],
    action = ['GET', 'HEAD'].includes(method) ? 'read' : method === 'DELETE' ? 'delete' : 'write';
  return JSON.parse(r.body).includes(group + '.' + action);
}
function routes({ get, post, commissions }) {
  post('/authenticator', 'user', (req, res, u, b) => {
    const current = C.config('totp-' + u.id);
    const cutoff = Date.now() - 600000;
    run('DELETE FROM ih16_attempts WHERE at<?', cutoff);
    check(one('SELECT count(*) n FROM ih16_attempts WHERE uid=?', u.id).n < 10, 'Tunggu 10 menit', 429);
    run('INSERT INTO ih16_attempts VALUES(?,?)', u.id, Date.now());
    check(
      bcrypt.compareSync(String(b.password || ''), one('SELECT pass FROM users WHERE id=?', u.id).pass),
      'Kata sandi salah',
      403,
    );
    if (b.action === 'start') {
      check(!current.enabled, 'Authenticator sudah aktif');
      const t = totp(u, new OTP.Secret({ size: 20 }));
      C.save('setup-' + u.id, { secret: t.secret.base32, expires: Date.now() + 300000 });
      return { uri: t.toString(), secret: t.secret.base32 };
    }
    const item = current.enabled ? current : C.config('setup-' + u.id);
    check(
      item.secret && (item.enabled || item.expires > Date.now()) && validOTP(u, item.secret, b.code),
      'Kode salah atau sudah dipakai',
    );
    C.save(
      'totp-' + u.id,
      current.enabled ? { enabled: false } : { secret: item.secret, enabled: true },
    );
    run('DELETE FROM channels WHERE name=?', 'setup-' + u.id);
    run('DELETE FROM v15_codes WHERE uid=?', u.id);
    run('DELETE FROM sessions WHERE user_id=? AND sid<>?', u.id, req.cookies.ih_sid);
  });
  post('/rights', 'owner', (req, res, u, b) => {
    check(
      one("SELECT 1 FROM users WHERE id=? AND role IN ('admin','ops','docs','finance')", b.uid) &&
        Array.isArray(b.deny) &&
        b.deny.every((x) => rights.includes(x.split('.')[0]) && /^[a-z]+\.(read|write|delete)$/.test(x)),
    );
    run('INSERT OR REPLACE INTO ih16_rights VALUES(?,?)', b.uid, JSON.stringify(b.deny));
  });
  post('/promo', 'owner', (req, res, u, b) => {
    check(
      /^[A-Z0-9_-]{2,32}$/.test(b.code) &&
        [b.quota, b.minimum, b.discount, b.service].every((v) => Number.isSafeInteger(v) && v >= 0) &&
        b.discount > 0 &&
        b.discount <= 100 &&
        /^\d{4}-\d\d-\d\d$/.test(b.until),
    );
    check(!b.service || one('SELECT id FROM services WHERE id=?', b.service));
    check(b.code !== require('./v15').settings().voucher, 'Sudah digunakan voucher global');
    run(
      'INSERT OR REPLACE INTO ih16_promos VALUES(?,?,?,?,?,?,?)',
      b.code,
      b.discount,
      b.until,
      b.quota,
      b.minimum,
      b.service,
      b.active === true,
    );
  });
  post('/request', 'mitra', (req, res, u, b) => {
    guard('payout');
    const r =
      u.partner_id && commissions(u.partner_id).find((x) => x.id === b.id && !x.at && x.amount > 0);
    check(r, 'Komisi tidak tersedia');
    check(
      run(
        "INSERT OR IGNORE INTO ih16_requests VALUES(?,?,?,'pending',?)",
        r.id,
        u.partner_id,
        r.amount,
        now(),
      ).changes,
      'Sudah diajukan',
    );
    L.notifyRoles(['owner'], 'Permintaan pencairan', r.code, '/pusat#partner');
  });
  post('/decision', 'owner', (req, res, u, b) => {
    check(['approved', 'rejected'].includes(b.status));
    if (b.status === 'approved')
      check(
        commissions(null).some((r) => r.id === b.id && !r.at),
        'Periksa kembali komisi',
      );
    check(
      run("UPDATE ih16_requests SET status=? WHERE oid=? AND status='pending'", b.status, b.id).changes,
    );
  });
  post('/contact', 'owner', (req, res, u, b) => {
    guard('crm');
    check(
      str(b.note, 1000) &&
        b.note.trim() &&
        /^\d{4}-\d\d-\d\d$/.test(b.due) &&
        one('SELECT id FROM leads WHERE id=? AND archived=0', b.lead),
    );
    run('INSERT INTO ih16_calls(lead,note,due,at) VALUES(?,?,?,?)', b.lead, b.note, b.due, now());
  });
  post('/offer', 'owner', (req, res, u, b) => {
    guard('crm');
    check(
      Array.isArray(b.ids) &&
        b.ids.length &&
        b.ids.length <= 30 &&
        one('SELECT id FROM leads WHERE id=? AND archived=0', b.lead),
    );
    const items = b.ids.map((id) =>
      one('SELECT id service_id,name,price FROM services WHERE id=? AND archived=0 AND active=1', id),
    );
    check(
      items.every((x) => x && x.price > 0),
      'Pilih layanan dengan harga publik',
    );
    const amount = items.reduce((n, r) => n + r.price, 0);
    return {
      id: run(
        'INSERT INTO ih16_quotes(lead,items,amount,until,at) VALUES(?,?,?,?,?)',
        b.lead,
        JSON.stringify(items),
        amount,
        addDays(today(), 14),
        now(),
      ).lastInsertRowid,
    };
  });
  get('/offer/:id', 'owner', (req, res) => {
    const r = one(
      'SELECT q.*,l.name FROM ih16_quotes q JOIN leads l ON l.id=q.lead WHERE q.id=?',
      req.params.id,
    );
    check(r);
    const pdf = new (require('pdfkit'))();
    pdf.pipe(res.attachment('Penawaran-' + r.id + '.pdf'));
    pdf
      .fontSize(20)
      .text('Penawaran #' + r.id)
      .moveDown()
      .fontSize(12)
      .text('Yth. ' + r.name)
      .text('Berlaku sampai ' + r.until)
      .moveDown();
    for (const x of JSON.parse(r.items)) pdf.text(x.name + ' — ' + L.rupiah(x.price));
    pdf.moveDown().text('Total jasa ' + L.rupiah(r.amount));
    pdf.end();
  });
  post('/rules', 'owner', (req, res, u, b) => {
    check(
      [b.sla, b.gold, b.platinum, b.keep].every((n) => Number.isSafeInteger(n) && n >= 0) &&
        b.sla <= 90 &&
        ((!b.gold && !b.platinum) || (b.gold > 0 && b.platinum > b.gold)) &&
        (!b.keep || b.keep >= 2),
      'Periksa SLA, ambang dan retensi minimal dua cadangan',
    );
    write(
      'rules',
      { assign: !!b.assign, sla: b.sla, gold: b.gold, platinum: b.platinum, keep: b.keep },
      u.id,
    );
  });
  post('/messages', 'owner', (req, res, u, b) => {
    check(
      str(b.mailketing, 1500) &&
        str(b.starsender, 1500) &&
        Number.isSafeInteger(b.delay) &&
        b.delay >= 0 &&
        b.delay <= 10080,
    );
    write('messages', { mailketing: b.mailketing, starsender: b.starsender, delay: b.delay }, u.id);
  });
  post('/retry', 'owner', (req, res, u, b) => {
    check(
      run(
        "UPDATE ih16_queue SET state='queued',attempts=0,due=? WHERE id=? AND state='failed'",
        Date.now(),
        b.id,
      ).changes,
    );
  });
  post('/reconcile', 'owner', async (req, res, u, b) => {
    await C.reconcile(b.ref);
  });
  get('/metrics', 'owner', (req) => {
    const { start, end } = req.query;
    check([start, end].every((s) => /^\d{4}-\d\d-\d\d$/.test(s)) && start <= end);
    return {
      sales: all(
        'SELECT substr(ordered_at,1,7) bulan,count(*) jumlah,sum(total) nilai FROM orders WHERE archived=0 AND ordered_at BETWEEN ? AND ? GROUP BY 1 ORDER BY 1',
        start,
        end,
      ),
      margin: all(
        "SELECT i.name layanan,count(*) jumlah,sum(i.price) nilai,sum(i.price-coalesce(i.cost,0)) margin FROM items i JOIN orders o ON i.order_id=o.id WHERE o.archived=0 AND o.status='completed' AND o.ordered_at BETWEEN ? AND ? GROUP BY i.name",
        start,
        end,
      ),
      cash: all(
        "SELECT substr(date,1,7) bulan,sum(debit) masuk,sum(credit) keluar,sum(debit-credit) neto FROM journal WHERE account='KAS' AND date BETWEEN ? AND ? GROUP BY 1",
        start,
        end,
      ),
      leads: all(
        'SELECT source sumber,count(*) prospek,sum(client_id IS NOT NULL) konversi FROM leads WHERE archived=0 AND substr(created_at,1,10) BETWEEN ? AND ? GROUP BY source',
        start,
        end,
      ),
    };
  });
}
module.exports = { second, enqueue, drain, work, assign, rights, denied, promo, routes };
