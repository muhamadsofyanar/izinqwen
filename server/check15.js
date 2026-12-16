'use strict';
delete process.env.RESTORE_FROM;
delete process.env.IH_S3_BUCKET;
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'izin-test-'));
Object.assign(process.env, {
  DATA_DIR: root + '/data',
  STORAGE_DIR: root + '/storage',
  BACKUP_DIR: root + '/backups',
  OWNER_EMAIL: 'owner@example.invalid',
  OWNER_PASSWORD: crypto.randomBytes(24).toString('hex'),
  BRAND_PHONE: '628111111111',
  PUBLIC_URL: 'https://example.invalid',
});
const { db, initialize, today } = require('./db');
initialize();
const run = (q, ...a) => db.prepare(q).run(...a),
  one = (q, ...a) => db.prepare(q).get(...a);
run("INSERT INTO clients(code,name) VALUES('V14','Lama')");
const v = require('./v15'),
  routes = {};
const app = {
  use(fn) {
    routes.middleware = fn;
  },
};
for (const method of ['get', 'post', 'put', 'delete'])
  app[method] = (url, ...fns) => {
    routes[method + url] = fns.at(-1);
  };
v.install(app);
v.migrate();
initialize();
require('./web')(app);
require('./registration')(app);
require('./recovery')(app);
const owner = { role: 'owner', id: 1, email: process.env.OWNER_EMAIL },
  client = { role: 'klien', id: 2, client_id: 1 };
async function call(url, body, user = owner, params = {}) {
  const fn = routes[(body ? 'post' : 'get') + (url.startsWith('/') ? url : '/api/v15/' + url)];
  assert(fn, url);
  let result;
  const res = {
    json(x) {
      result = x;
    },
    status(n) {
      if (n >= 400) throw Error('HTTP ' + n);
      return this;
    },
    set() {
      return this;
    },
    attachment() {
      return this;
    },
    send(x) {
      this.headersSent = true;
      result = x;
    },
    clearCookie() {
      return this;
    },
  };
  await fn({ body, user, params, ip: '127.0.0.1', path: '/', is: () => true }, res, (e) => {
    throw e;
  });
  return result;
}
(async () => {
  try {
    assert.equal(one('SELECT name FROM clients').name, 'Lama');
    await assert.rejects(call('config', {}, client));
    await assert.rejects(call('config', { commission: 10 }));
    require('./db').setSetting('blockers', JSON.stringify({ 'T5.20': { approved: true } }));
    await call('config', {
      commission: 10,
      discount: 20,
      voucher: 'COBA',
      until: '2099-12-31',
      color: '#123456',
      banner: 'Uji',
    });
    const payload = {
      services: [{ kode: 'AB', nama: 'Legal', kategori: 'Uji', publik: 100, minimum: 70, mitra: 60 }],
      website: [{ jenis: 'Artikel', judul: 'Contoh', isi: 'Halaman', tayang: 1 }],
    };
    const preview = await call('/api/import14', payload);
    await call('/api/import14', { ...payload, confirm: preview.token });
    assert.equal((await call('export/:type', null, owner, { type: 'website' }))[0].judul, 'Contoh');
    assert.equal((await call('quote', { id: 1, voucher: 'COBA' })).total, 80);
    await assert.rejects(call('quote', { id: 1, voucher: 'SALAH' }));
    const html = await call('/,/index.html,/layanan/:slug,/info/:id');
    assert(html.includes('pih-banner') && html.includes('id="biaya"'));
    assert.throws(() =>
      v.transfer('clients', [
        { code: 'AA', name: 'X' },
        { code: 'V14', name: 'X' },
      ]),
    );
    assert.equal(v.transfer('clients').length, 1);
    v.transfer('partners', [{ code: 'MP', name: 'Contoh', model: 'komisi', tier: 'Gold' }]);
    v.transfer('vendors', [{ name: 'Vendor' }]);
    v.transfer('leads', [{ name: 'Prospek' }]);
    v.transfer('prices', [{ code: 'AB', tier: 'Gold', price: 55 }]);
    assert.equal(v.price(1, { id: 1 }), 55);
    run('INSERT INTO partner_prices VALUES(1,1,45)');
    assert.equal(v.price(1, { id: 1 }), 45);
    run(
      "INSERT INTO orders(client_id,status,partner_id,total,ordered_at) VALUES(1,'completed',1,100,?)",
      today(),
    );
    assert.equal(v.commissions(null).length, 0);
    run("INSERT INTO invoices(order_id,status) VALUES(1,'paid')");
    await call('payout', { id: 1, amount: 10 });
    await assert.rejects(call('payout', { id: 1, amount: 10 }));
    assert.equal(v.commissions(1)[0].amount, 10);
    await call('builder', { id: 1, fields: ['Nama'], checklist: ['Berkas'] });
    await call('submit', { id: 1, labels: ['Nama'], answers: ['A & B'] }, client);
    const doc = await call('file/:id/:format', null, client, { id: 1, format: 'docx' });
    assert.equal(doc.toString('ascii', 0, 2), 'PK');
    assert(doc.includes(Buffer.from('A &amp; B')));
    await assert.rejects(
      call('file/:id/:format', null, { id: 3, role: 'klien' }, { id: 1, format: 'docx' }),
    );
    if (require.main === module && process.env.TEST_DOCX) fs.writeFileSync(process.env.TEST_DOCX, doc);
    const home = await call('home');
    assert.equal(home.submissions.length, 1);
    assert(home.texts.length > 10);
    await call('texts', { rows: [{ id: home.texts[0].id, value: 'Uji & contoh' }] });
    assert(
      require('./text15')
        .render(require('node:fs').readFileSync(require.resolve('../public/index.html'), 'utf8'))
        .includes('Uji &amp; contoh'),
    );
    if (process.env.TEST_HOME) fs.writeFileSync(process.env.TEST_HOME, JSON.stringify(home));
    assert.equal((await call('home', null, client)).config, undefined);
    run("INSERT INTO documents(title,expires_at) VALUES('Izin',?)", today());
    v.reminders();
    v.reminders();
    assert.equal(one('SELECT count(*) n FROM v15_alerts').n, 1);
    const token = crypto.randomBytes(12).toString('hex');
    run(
      "INSERT INTO v15_codes VALUES(1,'login',?,?,0)",
      crypto.createHash('sha256').update(token).digest('hex'),
      Date.now() + 5000,
    );
    assert(!v.verify(1, 'login', 'wrong'));
    assert(v.verify(1, 'login', token));
    assert(!v.verify(1, 'login', token));
    const dir = root + '/backups/' + (await call('backup', {})).folder;
    const { bootstrap } = require('./restore15');
    assert.throws(() => bootstrap(dir, root + '/data', root + '/storage'));
    fs.mkdirSync(root + '/volume');
    for (let i = 0; i < 2; i++) bootstrap(dir, root + '/volume/data', root + '/volume/storage');
    assert(fs.existsSync(root + '/volume/data/izinhukum.db'));
    require('./restore15')(dir, root + '/copy');
    assert.throws(() => require('./restore15')(dir, root + '/copy'));
    fs.appendFileSync(dir + '/data/izinhukum.db', 'bad');
    assert.throws(() => require('./restore15')(dir, root + '/bad'));
    assert(!fs.existsSync(root + '/bad'));
    console.log(
      'V15 OK: migration, roles, CMS, import, rollback, price, promo, commission, forms, DOCX, reminders, OTP, backup and restore',
    );
  } finally {
    db.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
