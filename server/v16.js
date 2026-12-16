'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { db, now, STORAGE_DIR, DATA_DIR } = require('./db'),
  { one, all, run, read, write, check, str, failure, enabled } = require('./core16');
const ops = require('./ops16'),
  C = require('./integrations'),
  forms = require('./forms16');
const ids = ['layanan', 'profile', 'karya', 'alur', 'voices', 'faq', 'kontak', 'extra'];
const features = ['forms', 'promo', 'automation', 'messages', 'crm', 'payout', 'pages'];
const esc = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function pages() {
  return enabled('pages')
    ? all(
        "SELECT body FROM ih16_versions WHERE id IN (SELECT MAX(id) FROM ih16_versions WHERE section LIKE 'page-%' GROUP BY section)",
      )
        .map((x) => JSON.parse(x.body))
        .filter((x) => x.published)
    : [];
}
function install(ctx) {
  const { app, get, post } = ctx;
  db.transaction(() => db.exec(fs.readFileSync(path.join(__dirname, 'migrations/016.sql'), 'utf8')))();
  run("UPDATE ih16_queue SET state='failed' WHERE state='sending'");
  forms.routes(ctx);
  ops.routes(ctx);
  get('/studio', 'user', (req, res, u) => {
    const out = {
      features: read('features'),
      totp: !!C.config('totp-' + u.id).enabled,
      files: all(
        'SELECT f.id,f.idx,f.submission FROM ih16_files f JOIN v15_submissions s ON f.submission=s.id WHERE s.uid=? OR ?',
        u.id,
        u.role === 'owner',
      ),
    };
    if (u.role === 'mitra' && u.partner_id) {
      out.requests = all('SELECT * FROM ih16_requests WHERE pid=?', u.partner_id);
      out.target = read('rules').gold || 0;
      out.score = one(
        "SELECT coalesce(sum(total),0) n FROM orders WHERE archived=0 AND status='completed' AND partner_id=?",
        u.partner_id,
      ).n;
    }
    if (u.role !== 'owner') return out;
    out.pages = all(
      "SELECT body FROM ih16_versions WHERE id IN (SELECT MAX(id) FROM ih16_versions WHERE section LIKE 'page-%' GROUP BY section)",
    ).map((x) => JSON.parse(x.body));
    return {
      ...out,
      ids,
      layout: read('layout'),
      rules: read('rules'),
      messages: read('messages'),
      rights: ops.rights,
      matrix: all('SELECT * FROM ih16_rights'),
      media: fs.readdirSync(path.join(STORAGE_DIR, 'web')).filter((n) => /^[a-f0-9]{32}\.jpg$/.test(n)),
      revisions: all(
        "SELECT * FROM ih16_versions WHERE section='layout' OR section LIKE 'page-%' OR section LIKE 'letter-%' ORDER BY id DESC LIMIT 150",
      ),
      letters: all(
        "SELECT section,body FROM ih16_versions WHERE id IN (SELECT MAX(id) FROM ih16_versions WHERE section LIKE 'letter-%' GROUP BY section)",
      ),
      promos: all(
        'SELECT p.*,(SELECT count(*) FROM ih16_redemptions WHERE code=p.code) used FROM ih16_promos p',
      ),
      requests: all(
        'SELECT r.*,p.name FROM ih16_requests r JOIN partners p ON p.id=r.pid ORDER BY at DESC LIMIT 300',
      ),
      leads: all(
        'SELECT id,name,status,client_id FROM leads WHERE archived=0 ORDER BY id DESC LIMIT 500',
      ),
      calls: all(
        'SELECT c.*,l.name FROM ih16_calls c JOIN leads l ON c.lead=l.id ORDER BY c.id DESC LIMIT 100',
      ),
      offers: all(
        'SELECT q.*,l.name,l.client_id FROM ih16_quotes q JOIN leads l ON l.id=q.lead ORDER BY q.id DESC LIMIT 100',
      ),
      calendar: all(
        "SELECT o.id,o.code,o.status,o.due_at,u.name FROM orders o LEFT JOIN users u ON o.pic_id=u.id WHERE o.archived=0 AND o.status NOT IN ('completed','cancelled') ORDER BY due_at LIMIT 500",
      ),
      queue: all('SELECT id,uid,channel,state,due,attempts FROM ih16_queue ORDER BY id DESC LIMIT 100'),
      bills: all('SELECT ref,mode,state,at,amount FROM checkout ORDER BY at DESC LIMIT 100'),
      errors: all('SELECT * FROM ih16_errors ORDER BY id DESC LIMIT 40'),
      health: {
        uptime: Math.round(process.uptime()),
        database: fs.statSync(path.join(DATA_DIR, 'izinhukum.db')).size,
        s3: !!process.env.IH_S3_BUCKET,
        node: process.version,
      },
    };
  });
  post(
    '/features',
    'owner',
    (req, res, u, b) =>
      write('features', Object.fromEntries(features.map((k) => [k, b[k] !== false])), u.id) && {
        ok: true,
      },
  );
  post('/layout', 'owner', (req, res, u, b) => {
    check(
      Array.isArray(b.order) &&
        b.order.length === ids.length &&
        ids.every((x) => b.order.includes(x)) &&
        Array.isArray(b.hidden) &&
        b.hidden.every((x) => ids.includes(x)),
    );
    check(
      ['inherit', 'Georgia', 'Arial', 'Montserrat'].includes(b.font) &&
        Number.isInteger(b.size) &&
        b.size >= 14 &&
        b.size <= 22,
    );
    check(!b.icon || /^[a-f0-9]{32}\.jpg$/.test(b.icon));
    write(
      'layout',
      { font: b.font, size: b.size, order: b.order, hidden: b.hidden, icon: b.icon || '' },
      u.id,
    );
  });
  post('/bulk-pages', 'owner', (req, res, u, b) => {
    check(
      Array.isArray(b.slugs) &&
        b.slugs.length &&
        b.slugs.length <= 100 &&
        typeof b.published === 'boolean',
    );
    db.transaction(() => {
      for (const slug of new Set(b.slugs)) {
        const p = read('page-' + slug);
        check(p.slug === slug);
        write('page-' + slug, { ...p, published: b.published }, u.id);
      }
    })();
  });
  post('/cities', 'owner', (req, res, u, b) => {
    const service = one('SELECT * FROM services WHERE id=? AND active=1 AND archived=0', b.service);
    check(
      service &&
        Array.isArray(b.cities) &&
        b.cities.length > 0 &&
        b.cities.length <= 100 &&
        b.cities.every((x) => str(x, 70) && x.trim() && !/[<>]/.test(x)) &&
        str(b.template, 3000) &&
        b.template.includes('{{kota}}'),
      'Isi kota dan variabel {{kota}}',
    );
    db.transaction(() => {
      for (const city of b.cities) {
        const title = service.name + ' di ' + city,
          slug = title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        check(
          slug.length <= 70 &&
            slug.length >= 2 &&
            !one('SELECT id FROM ih16_versions WHERE section=?', 'page-' + slug),
          'Slug terlalu panjang atau sudah ada: ' + slug,
        );
        write(
          'page-' + slug,
          {
            slug,
            title,
            text: b.template
              .replaceAll('{{kota}}', () => city)
              .replaceAll('{{layanan}}', () => service.name),
            published: !!b.published,
          },
          u.id,
        );
      }
    })();
  });
  post('/page', 'owner', (req, res, u, b) => {
    check(
      /^[a-z0-9-]{2,70}$/.test(b.slug) &&
        str(b.title, 120) &&
        b.title.trim() &&
        str(b.text, 12000) &&
        b.text.trim(),
    );
    write(
      'page-' + b.slug,
      { slug: b.slug, title: b.title, text: b.text, published: !!b.published },
      u.id,
    );
  });
  post('/revision', 'owner', (req, res, u, b) => {
    const r = one(
      "SELECT * FROM ih16_versions WHERE id=? AND (section='layout' OR section LIKE 'page-%' OR section LIKE 'letter-%')",
      b.id,
    );
    check(r);
    write(r.section, JSON.parse(r.body), u.id);
  });
  app.get('/api/live16', (req, res) => {
    if (!req.user) return res.sendStatus(401);
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const tick = () => {
      if (
        !one(
          'SELECT 1 FROM sessions WHERE sid=? AND user_id=? AND expires>?',
          req.cookies.ih_sid,
          req.user.id,
          Date.now(),
        )
      ) {
        clearInterval(timer);
        res.end();
        return;
      }
      res.write(
        'data: ' +
          one('SELECT count(*) n FROM notifications WHERE user_id=? AND read=0', req.user.id).n +
          '\n\n',
      );
    };
    const timer = setInterval(tick, 10000);
    timer.unref();
    res.once('close', () => clearInterval(timer));
    tick();
  });
  app.get('/halaman/:slug', (req, res) => {
    const page = pages().find((x) => x.slug === req.params.slug);
    if (!page) return res.sendStatus(404);
    const title = esc(page.title),
      desc = esc(page.text.slice(0, 160));
    res.send(
      '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
        title +
        '</title><meta property="og:title" content="' +
        title +
        '"><meta name="description" content="' +
        desc +
        '"><link rel="stylesheet" href="/css/pusat.css"><main><a href="/">← Beranda</a><h1>' +
        title +
        '</h1><article style="white-space:pre-wrap">' +
        esc(page.text) +
        '</article></main></html>',
    );
  });
  const tick = () => {
    try {
      ops.work();
      ops.drain().catch((e) => failure('outbox', e));
    } catch (e) {
      failure('scheduler', e);
    }
  };
  setInterval(tick, 60000).unref();
}
function decorate(html) {
  const l = read('layout');
  return html.replace(
    '</head>',
    () =>
      '<script type="application/json" id="layout16">' +
      JSON.stringify(l).replaceAll('<', '\\u003c') +
      '</script><script defer src="/js/layout16.js"></script>' +
      (l.icon ? '<link rel="icon" href="/media/' + l.icon + '">' : '') +
      '</head>',
  );
}
async function archive(dir) {
  const env = process.env;
  if (env.IH_S3_BUCKET) {
    const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
    const client = new S3Client({
      region: env.AWS_REGION || 'auto',
      endpoint: env.IH_S3_ENDPOINT || undefined,
      forcePathStyle: true,
    });
    try {
      for (const file of [
        ...Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'SHA256.json'), 'utf8'))),
        'SHA256.json',
      ]) {
        const target = path.join(dir, file);
        await client.send(
          new PutObjectCommand({
            Bucket: env.IH_S3_BUCKET,
            Key: 'izinhukum/' + path.basename(dir) + '/' + file,
            Body: fs.createReadStream(target),
            ContentLength: fs.statSync(target).size,
          }),
        );
      }
    } catch (e) {
      failure('s3', e);
      throw Error('Backup lokal tersimpan, cek penyimpanan S3');
    } finally {
      client.destroy();
    }
  }
  run('INSERT OR IGNORE INTO ih16_backups VALUES(?,?)', path.basename(dir), now());
  const keep = read('rules').keep;
  if (keep >= 2) {
    const root = path.dirname(dir);
    const candidates = fs
      .readdirSync(root, { withFileTypes: true })
      .filter(
        (f) =>
          f.isDirectory() &&
          one('SELECT 1 FROM ih16_backups WHERE folder=?', f.name) &&
          /^PIH-\d{4}-\d\d-\d\dT[\d-]+Z-\w+$/.test(f.name) &&
          fs.existsSync(path.join(root, f.name, 'SHA256.json')),
      )
      .map((f) => f.name)
      .sort()
      .reverse();
    for (const name of candidates.slice(keep))
      if (name !== path.basename(dir)) {
        fs.rmSync(path.join(root, name), { recursive: true });
        run('DELETE FROM ih16_backups WHERE folder=?', name);
      }
  }
}
module.exports = { install, decorate, pages, archive };
