'use strict';
delete process.env.RESTORE_FROM;
delete process.env.IH_S3_BUCKET;
// Isolated HTTP integration. All outbound provider calls are intercepted in this process.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  crypto = require('node:crypto');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pih-http-')),
  random = () => crypto.randomBytes(24).toString('hex');
const password = random(),
  email = 'owner@example.invalid';
Object.assign(process.env, {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: '0',
  SESSION_COOKIE_SECURE: 'false',
  DATA_DIR: tmp + '/data',
  BACKUP_DIR: tmp + '/bak',
  STORAGE_DIR: tmp + '/files',
  OWNER_PASSWORD: password,
  OWNER_EMAIL: email,
  BRAND_PHONE: '628111111111',
  REGISTRATION_ENABLED: 'true',
  PUBLIC_URL: 'https://example.invalid',
});
const local = global.fetch,
  messages = [],
  server = require('./index'),
  { db } = require('./db');
let payment;
global.fetch = async (url, opts) => {
  const host = new URL(url).hostname;
  if (host === 'pay.doit.id') {
    if (opts.body)
      payment = {
        ...JSON.parse(opts.body),
        id: random(),
        status: 'pending',
        hosted_url: 'https://pay.doit.id/demo',
      };
    return Response.json(payment);
  }
  if (!['api.starsender.online', 'api.mailketing.co.id'].includes(host))
    throw Error('Unexpected destination');
  messages.push(JSON.parse(opts.body));
  return Response.json({ success: true });
};
server.once('listening', async () => {
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    async function request(url, body, cookie = '', expected = 200, headers = {}) {
      const r = await local(base + '/api/' + url, {
        headers: { 'Content-Type': 'application/json', cookie, ...headers },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, expected, url + ' HTTP ' + r.status);
      if (url === 'auth/login' && r.ok) return r.headers.get('set-cookie').split(';')[0];
      if (r.headers.get('content-type')?.includes('json')) return r.json();
      return Buffer.from(await r.arrayBuffer());
    }
    const owner = await request('auth/login', { email, password });
    const post = (url, b) => request(url, b, owner);
    await request('v15/import', { type: 'partners', rows: [] }, owner, 403);
    await post('blockers/MIGRASI/approve', { decision: 'Test fixture' });
    await post('v15/import', {
      type: 'partners',
      rows: [{ code: 'TEST', name: 'Mitra', tier: 'Silver', model: 'komisi' }],
    });
    const user = 'client@example.invalid';
    await request(
      'register',
      { email: user, password, name: 'Uji', phone: '628111111112', role: 'klien', ref: 'TEST' },
      '',
      202,
    );
    await post('registrations/1', { action: 'approve' });
    assert.equal(db.prepare('SELECT partner_id FROM clients').get().partner_id, 1);
    const client = await request('auth/login', { email: user, password });
    await post('services', {
      name: 'NIB',
      code: 'AB',
      category: 'Izin',
      price: 100000,
      minimum: 80000,
      partner_default: 70000,
    });
    await post('v15/price', { id: 1, Silver: '60000', Gold: '55000', Platinum: '50000' });
    await request(
      'register',
      {
        email: 'partner@example.invalid',
        password,
        name: 'Mitra lain',
        phone: '628111111113',
        role: 'mitra',
      },
      '',
      202,
    );
    await post('registrations/2', { action: 'approve' });
    const partner = await request('auth/login', { email: 'partner@example.invalid', password });
    assert.equal((await request('portal/partner/catalog', null, partner))[0].partner_price, 60000);
    await post('v15/builder', { id: 1, fields: ['Nama'], checklist: ['Identitas'] });
    await request('v15/submit', { id: 1, labels: ['Nama'], answers: ['Uji'] }, client);
    const pdf = await request('v15/file/1/pdf', null, client);
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    if (process.env.TEST_PDF) fs.writeFileSync(process.env.TEST_PDF, pdf);
    await post('integrations/mailketing', { enabled: true, token: random(), sender: 'Test', email });
    await post('integrations/starsender', { enabled: true, token: random() });
    await post('v15/verify', {});
    const otp = () => messages.findLast((x) => x.subject?.includes('Kode')).content.match(/\d{8}/)[0];
    await post('v15/verify', { code: otp(), second: true });
    await request('auth/login', { email, password }, '', 401);
    const current = otp();
    await request('auth/login', { email, password, otp: current });
    await request('auth/login', { email, password, otp: current }, '', 401);
    const secret = random();
    await post('integrations/doit', {
      enabled: true,
      mode: 'live',
      token: 'pb_live_' + random(),
      secret,
    });
    db.exec(
      "INSERT INTO invoices(code,client_id,audience,status,total) VALUES('INV',1,'klien','issued',100000);INSERT INTO terms(invoice_id,amount) VALUES(1,100000)",
    );
    await request('checkout/1', {}, client);
    payment.status = 'paid';
    const event = { type: 'payment.paid', id: random(), data: payment },
      t = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHmac('sha256', secret)
      .update(t + '.' + JSON.stringify(event))
      .digest('hex');
    await request('doit/webhook', event, '', 403);
    for (let i = 0; i < 2; i++)
      await request('doit/webhook', event, '', 200, { 'PayBridge-Signature': 't=' + t + ',v1=' + sig });
    assert.equal(db.prepare('SELECT count(*) n FROM payments').get().n, 1);
    assert.equal(db.prepare('SELECT status FROM invoices').get().status, 'paid');
    assert(messages.some((x) => x.messageType === 'text'));
    await post('v15/messages', { starsender: 'Halo {{nama}}', mailketing: 'Info {{judul}}', delay: 20 });
    require('./lib').notify(1, 'Testing', 'Queue', '/');
    const queued = db
      .prepare(
        "SELECT * FROM ih16_queue WHERE state='queued' AND channel='starsender' ORDER BY id DESC LIMIT 1",
      )
      .get();
    assert(queued.due > Date.now() && queued.body.startsWith('Halo '));
    const mock = global.fetch;
    global.fetch = async () => Response.json({ success: false });
    db.prepare('UPDATE ih16_queue SET due=0 WHERE id=?').run(queued.id);
    await require('./ops16').drain();
    assert.equal(db.prepare('SELECT state FROM ih16_queue WHERE id=?').get(queued.id).state, 'retry');
    global.fetch = mock;
    db.prepare('UPDATE ih16_queue SET due=0 WHERE id=?').run(queued.id);
    await require('./ops16').drain();
    assert.equal(db.prepare('SELECT state FROM ih16_queue WHERE id=?').get(queued.id).state, 'sent');
    await request('v15/forgot', { email: user });
    const token = messages
      .findLast((x) => x.subject?.includes('Pemulihan'))
      .content.match(/[a-f0-9]{48}/)[0];
    await request('auth/recover', { token, password: random() });
    await request('v15/home', null, client, 403);
    await post('v15/config', { maintenance: true });
    await request('public/services', null, '', 503);
    await post('v15/config', { maintenance: false });
    await post('v15/logout', {});
    await request('v15/home', null, owner, 403);
    console.log(
      'V15 HTTP OK: referral, PDF, OTP, recovery, simulated Doit/WA/email, maintenance, sessions',
    );
  } finally {
    server.close();
    global.fetch = local;
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
