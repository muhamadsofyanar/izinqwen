'use strict';
const assert = require('node:assert/strict'),
  os = require('node:os'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ih16-')),
  password = crypto.randomBytes(22).toString('hex'),
  email = 'owner@example.invalid';
for (const k of ['RESTORE_FROM', 'IH_S3_BUCKET', 'IH_S3_ENDPOINT']) delete process.env[k];
Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '0',
  HOST: '127.0.0.1',
  SESSION_COOKIE_SECURE: 'false',
  DATA_DIR: tmp + '/data',
  STORAGE_DIR: tmp + '/files',
  BACKUP_DIR: tmp + '/backup',
  OWNER_EMAIL: email,
  OWNER_PASSWORD: password,
  BRAND_PHONE: '628111111111',
});
const server = require('./index'),
  { db, today } = require('./db'),
  { run, one } = require('./core16');
server.once('listening', async () => {
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    async function call(p, b, cookie = '', expected = 200) {
      const r = await fetch(base + '/api/' + p, {
        method: b ? 'POST' : 'GET',
        headers: { cookie, 'Content-Type': 'application/json' },
        body: b ? JSON.stringify(b) : undefined,
      });
      const buf = Buffer.from(await r.arrayBuffer());
      assert.equal(r.status, expected, p + ' ' + buf.toString().slice(0, 120));
      if (r.headers.has('set-cookie')) return r.headers.get('set-cookie').split(';')[0];
      if (r.headers.get('content-type')?.includes('json')) return JSON.parse(buf);
      return buf;
    }
    const owner = await call('auth/login', { email, password });
    const api = (p, b, status) => call('v15/' + p, b, owner, status);
    const users = {};
    for (const role of ['admin', 'ops', 'finance', 'docs', 'mitra', 'klien']) {
      const address = role + '@example.invalid';
      run(
        'INSERT INTO users(name,email,role,pass,client_id,partner_id) SELECT ?,?,?,pass,?,? FROM users WHERE id=1',
        role,
        address,
        role,
        role === 'klien' ? 1 : null,
        role === 'mitra' ? 1 : null,
      );
      users[role] = await call('auth/login', { email: address, password });
      await call('v15/features', {}, users[role], 403);
      assert(!('matrix' in (await call('v15/studio', null, users[role]))));
    }
    const { mitra, klien, ops } = users;
    await api('rights', { uid: 3, deny: ['orders.read'] });
    await call('orders', null, ops, 403);
    await api('page', { slug: 'bandung', title: 'Kota', text: 'Pertama', published: true });
    const rev = one("SELECT id FROM ih16_versions WHERE section='page-bandung'");
    await api('page', { slug: 'bandung', title: 'Kota', text: 'Kedua', published: false });
    assert.equal((await fetch(base + '/halaman/bandung')).status, 404);
    await api('revision', rev);
    assert((await (await fetch(base + '/halaman/bandung')).text()).includes('Pertama'));
    assert((await (await fetch(base + '/sitemap.xml')).text()).includes('/halaman/bandung'));
    await call(
      'services',
      {
        code: 'AB',
        name: 'PT',
        category: 'izin',
        price: 100000,
        partner_default: 60000,
        minimum: 70000,
      },
      owner,
    );
    await api('cities', {
      service: 1,
      cities: ['Jakarta', 'Solo'],
      template: '{{layanan}} di {{kota}}',
      published: true,
    });
    await api('bulk-pages', { slugs: ['pt-di-solo', 'pt-di-jakarta'], published: false });
    assert.equal((await fetch(base + '/halaman/pt-di-solo')).status, 404);
    const labels = ['Nama', 'Bentuk|select|PT;CV', 'Tanggal|date', 'Setuju|check', 'Berkas|file'];
    await api('builder', {
      id: 1,
      fields: labels,
      checklist: [],
      workflow: ['1|client|Kirim', '2|qa|Uji'],
    });
    await api('builder', { id: 1, fields: labels, checklist: [], workflow: ['2|client|Kirim'] }, 400);
    await api('letter', { id: 1, text: '{{nomor}} Surat {{Nama}}' });
    const answers = ['Uji', 'PT', today(), 'Ya', Buffer.from('%PDF-1.4').toString('base64')];
    await call('v15/submit', { id: 1, labels, answers }, klien);
    await call('v15/attachment/1', null, mitra, 404);
    assert.equal((await call('v15/attachment/1', null, klien)).toString(), '%PDF-1.4');
    answers[1] = 'lain';
    await call('v15/submit', { id: 1, labels, answers }, klien, 400);
    await api('letter', { id: 1, text: 'Baru' });
    assert((await api('file/1/docx')).includes(Buffer.from('1 Surat Uji')));
    await api('features', { forms: false });
    await call('v15/submit', { id: 1, labels, answers }, klien, 403);
    await api('features', { forms: true, automation: true });
    await api('rules', { sla: 1, gold: 10000, platinum: 50000, assign: true, keep: 2 });
    run("INSERT INTO partners(name,model,tier) VALUES('M','komisi','Silver')");
    run("INSERT INTO clients(name,phone,partner_id) VALUES('Uji','628111111111',1)");
    await call('blockers/T5.20/approve', { decision: 'Test' }, owner);
    await api('config', { commission: 10 });
    await api('promo', {
      code: 'UJI',
      minimum: 0,
      discount: 10,
      quota: 1,
      service: 1,
      active: true,
      until: today(),
    });
    const order = { client_id: 1, items: [{ service_id: 1 }], voucher: 'UJI' };
    await call('orders', order, owner);
    assert.equal(one('SELECT count(*) n FROM stages').n, 2);
    assert.equal(one('SELECT total FROM orders').total, 90000);
    assert.equal(one('SELECT pic_id FROM orders').pic_id, 3);
    await call('orders', order, owner, 400);
    run("UPDATE orders SET status='completed',partner_id=1 WHERE id=1");
    run("INSERT INTO invoices(order_id,status,total) VALUES(1,'paid',90000)");
    await call('v15/request', { id: 1 }, mitra);
    await api('payout', { id: 1, amount: 9000 }, 400);
    await api('decision', { id: 1, status: 'approved' });
    await api('payout', { id: 1, amount: 9000 });
    assert.equal(one('SELECT status FROM ih16_requests').status, 'paid');
    run("INSERT INTO leads(name,phone,client_id) VALUES('Uji','628111111111',1)");
    await api('contact', { lead: 1, due: today(), note: 'Hubungi' });
    require('./ops16').work();
    assert.equal(one('SELECT tier FROM partners').tier, 'Platinum');
    assert.equal(one('SELECT done FROM ih16_calls').done, 1);
    await api('offer', { lead: 1, ids: [1, 1] });
    assert((await api('offer/1')).includes(Buffer.from('%PDF')));
    await call('orders', { offerId: 1 }, owner);
    await call('orders', { offerId: 1 }, owner, 409);
    const metrics = await api('metrics?start=' + today() + '&end=' + today());
    assert.equal(metrics.sales[0].jumlah, 2);
    const setup = await api('authenticator', { action: 'start', password });
    const OTP = require('otpauth'),
      code = new OTP.TOTP({ secret: setup.secret }).generate();
    await api('authenticator', { password, code });
    await call('auth/login', { email, password, otp: code }, '', 401);
    assert((await api('studio')).totp);
    const http = require('node:http'),
      received = [];
    const mock = http.createServer((req, res) => {
      req.resume();
      req.on('end', () => {
        received.push(req.url);
        res.writeHead(200, { ETag: '"ok"' });
        res.end();
      });
    });
    await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
    Object.assign(process.env, {
      IH_S3_BUCKET: 'ih-test',
      IH_S3_ENDPOINT: 'http://127.0.0.1:' + mock.address().port,
      AWS_REGION: 'us-east-1',
      AWS_ACCESS_KEY_ID: crypto.randomBytes(16).toString('hex'),
      AWS_SECRET_ACCESS_KEY: crypto.randomBytes(24).toString('hex'),
    });
    try {
      await api('backup', {});
      assert(received.at(-1).includes('SHA256.json'));
      assert(received.some((u) => u.includes('izinhukum.db')));
    } finally {
      delete process.env.IH_S3_BUCKET;
      mock.close();
    }
    for (let i = 0; i < 2; i++) await api('backup', {});
    assert.equal(fs.readdirSync(tmp + '/backup').length, 2);
    console.log(
      'V16 OK: 7 roles, access, revision, page, letters, files, voucher quota, auto-PIC, payout, offer, report, authenticator, retention',
    );
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
