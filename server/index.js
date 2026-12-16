'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
if(process.env.RESTORE_FROM)require('./restore15').bootstrap(process.env.RESTORE_FROM,process.env.DATA_DIR,process.env.STORAGE_DIR);
const { db, initialize, now, getSetting } = require('./db');
const L = require('./lib');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === 'production';
const SECURE = process.env.SESSION_COOKIE_SECURE === 'true';

if(PROD && !SECURE)throw Error('Aktifkan SESSION_COOKIE_SECURE=true untuk HTTPS');
initialize();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.post('/api/doit/webhook',express.raw({type:'application/json',limit:'256kb'}),require('./integrations').hook);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const attempts = new Map();
function throttled(ip) {
  const a = attempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60 * 1000) { a.n = 0; a.t = Date.now(); }
  attempts.set(ip, a);
  return a.n >= 12;
}

app.use((req, res, next) => {
  const sid = req.cookies?.ih_sid;
  if (sid) {
    const s = db.prepare('SELECT * FROM sessions WHERE sid=?').get(sid);
    if (s && s.expires > Date.now()) {
      const u = db.prepare('SELECT * FROM users WHERE id=? AND active=1').get(s.user_id);
      if (u) req.user = { id: u.id, name: u.name, email: u.email, role: u.role, client_id: u.client_id, partner_id: u.partner_id };
    } else if (s) db.prepare('DELETE FROM sessions WHERE sid=?').run(sid);
  }
  next();
});

const v15=require('./v15');
v15.install(app);
require('./registration')(app);
require('./recovery')(app);
app.post('/api/auth/login', (req, res) => {
  const ip = req.ip;
  if (throttled(ip)) return res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi 15 menit.' });
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(String(email || '').toLowerCase().trim());
  const a = attempts.get(ip) || { n: 0, t: Date.now() };
  if (!u || typeof password!=='string'||Buffer.byteLength(password)>72||!bcrypt.compareSync(String(password || ''), u.pass)) {
    attempts.set(ip, { n: a.n + 1, t: a.t });
    L.audit({ ip, user: u ? { id: u.id } : null }, 'login_failed', 'users', u?.id, { email });
    return res.status(401).json({ error: 'Email atau kata sandi salah' });
  }
  if(v15.settings().maintenance&&u.role!=='owner')return res.status(503).json({error:'Pemeliharaan sedang berlangsung'});
  if(v15.second(u,req,res)){attempts.set(ip,{n:a.n+1,t:a.t});return}
  attempts.delete(ip);
  const sid = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions(sid,user_id,expires,created_at) VALUES(?,?,?,?)').run(sid, u.id, Date.now() + 12 * 3600 * 1000, now());
  res.cookie('ih_sid', sid, { httpOnly: true, sameSite: 'lax', secure: SECURE, maxAge: 12 * 3600 * 1000, path: '/' });
  L.audit({ ip, user: { id: u.id } }, 'login', 'users', u.id, {});
  const home = ['mitra'].includes(u.role) ? '/app#/mitra/home' : ['klien'].includes(u.role) ? '/app#/klien/home' : '/app#/admin/dashboard';
  res.json({ ok: true, role: u.role, redirect: home });
});
app.post('/api/auth/logout', (req, res) => {
  const sid = req.cookies?.ih_sid;
  if (sid) db.prepare('DELETE FROM sessions WHERE sid=?').run(sid);
  if (req.user) L.audit(req, 'logout', 'users', req.user.id, {});
  res.clearCookie('ih_sid', { path: '/' }).json({ ok: true });
});
app.get('/api/me', (req, res) => res.json({ user: req.user || null }));
app.get('/api/public/services', (req, res) => {
  res.json(db.prepare('SELECT id,code,name,category,price,rate_note,duration_days,description,requirements,workflow FROM services WHERE archived=0 AND active=1 ORDER BY sequence,category,name').all()
    .map(s => ({ ...s, requirements: JSON.parse(s.requirements), workflow: JSON.parse(s.workflow) })));
});
app.get('/api/public/stats', (req, res) => {
  res.json({
    clients: db.prepare('SELECT COUNT(*) n FROM clients WHERE archived=0').get().n,
    orders: db.prepare('SELECT COUNT(*) n FROM orders').get().n,
    done: db.prepare("SELECT COUNT(*) n FROM orders WHERE status='completed'").get().n,
    partners: db.prepare('SELECT COUNT(*) n FROM partners WHERE status=\'active\'').get().n
  });
});

require('./web')(app);
app.use('/api/portal', (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Belum masuk' }), require('./portal'));
app.use('/api', (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Belum masuk' }), require('./api'));

const PUB = path.join(__dirname, '..', 'public');
app.get('/sw.js',(req,res)=>res.set('Cache-Control','no-cache').sendFile(path.join(PUB,'sw.js')));
app.use(express.static(PUB, { extensions: ['html'], maxAge: PROD ? '1h' : 0 }));
app.get('/app', (req, res) => res.sendFile(path.join(PUB, 'app.html')));
app.get('/login', (req, res) => res.sendFile(path.join(PUB, 'login.html')));
app.get('/healthz', (req, res) => res.json({ ok: true, ts: now() }));
app.get('/503', (req,res)=>res.status(503).sendFile(path.join(PUB,'503.html')));
app.get('*', (req,res)=>res.status(404).sendFile(path.join(PUB,'404.html')));

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if(status>=500){require('./core16').failure('http',err);console.error(err.name,err.code||status)}
  res.status(status).json({ error: PROD && status>=500?'Kesalahan server':err.message || 'Kesalahan server' });
});

const server = app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  console.log(`\n  Praktisi Izin Hukum berjalan di http://127.0.0.1:${server.address().port}`);
  console.log(`  Portal: /login  •  Health: /healthz\n`);
});
module.exports = server;
