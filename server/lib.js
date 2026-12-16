'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, now, today, getSetting, isApproved, STORAGE_DIR } = require('./db');

const rupiah = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const round = (n) => Math.round(Number(n) || 0);

function nextCode(prefix, table, column = 'code') {
  const year = new Date().getFullYear();
  const key = `${prefix}:${year}`;
  const tx = db.transaction(() => {
    const row = db.prepare('SELECT n FROM counters WHERE k=?').get(key);
    const n = (row ? row.n : 0) + 1;
    db.prepare('INSERT INTO counters(k,n) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=excluded.n').run(key, n);
    return `${prefix}/${year}/${String(n).padStart(4, '0')}`;
  });
  return tx();
}
function nextSimple(prefix, table, column, pad = 4) {
  const last = db.prepare(`SELECT ${column} v FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`).get(`${prefix}-%`);
  const n = last ? parseInt(String(last.v).split('-').pop(), 10) + 1 : 1;
  return `${prefix}-${String(n).padStart(pad, '0')}`;
}

function audit(req, action, entity, entityId, detail) {
  db.prepare('INSERT INTO audit(at,user_id,action,entity,entity_id,detail,ip) VALUES(?,?,?,?,?,?,?)')
    .run(now(), req?.user?.id || null, action, entity, entityId || null, typeof detail === 'string' ? detail : JSON.stringify(detail || {}), req?.ip || '');
}
function activity(orderId, userId, text, kind = 'info') {
  db.prepare('INSERT INTO activity(order_id,at,user_id,text,kind) VALUES(?,?,?,?,?)').run(orderId, now(), userId || null, text, kind);
}
function notify(userId, title, body, link) {
  if (!userId) return;
  db.prepare('INSERT INTO notifications(user_id,title,body,link,at) VALUES(?,?,?,?,?)').run(userId, title, body, link || '', now());
  const nid=db.prepare('SELECT last_insert_rowid() id').get().id;
  setImmediate(()=>{try{if(db.prepare('SELECT 1 FROM notifications WHERE id=? AND user_id=? AND title=?').get(nid,userId,title))require('./integrations').dispatch(userId,title);}catch{}});
}
function notifyRoles(roles, title, body, link) {
  const qs = roles.map(() => '?').join(',');
  for (const u of db.prepare(`SELECT id FROM users WHERE role IN (${qs}) AND active=1`).all(...roles)) notify(u.id, title, body, link);
}

function periodLocked(dateStr) {
  const m = String(dateStr).slice(0, 7);
  const r = db.prepare('SELECT locked FROM periods WHERE month=?').get(m);
  return !!(r && r.locked);
}
function post(date, ref, lines, memo) {
  const d = date || today();
  if (periodLocked(d)) { const e = new Error(`Periode ${d.slice(0, 7)} terkunci. Gunakan jurnal koreksi pada periode berjalan.`); e.status = 423; throw e; }
  const debit = lines.reduce((a, l) => a + round(l[1] || 0), 0);
  const credit = lines.reduce((a, l) => a + round(l[2] || 0), 0);
  if (debit !== credit) { const e = new Error('Jurnal tidak seimbang'); e.status = 500; throw e; }
  const ins = db.prepare('INSERT INTO journal(date,ref,account,debit,credit,memo) VALUES(?,?,?,?,?,?)');
  for (const l of lines) ins.run(d, ref, l[0], round(l[1] || 0), round(l[2] || 0), memo || '');
}
function balance(account, from, to) {
  const r = db.prepare(
    `SELECT COALESCE(SUM(debit),0) d, COALESCE(SUM(credit),0) c
     FROM journal WHERE account=? AND date>=? AND date<=?`
  ).get(account, from || '0000-01-01', to || '9999-12-31');
  return { debit: r.d, credit: r.c, net: r.d - r.c };
}

const ACCOUNTS = ['KAS', 'PIUTANG', 'DITERIMA_DIMUKA', 'PENDAPATAN', 'HPP', 'OPEX', 'UTANG', 'PPN_KELUARAN', 'KOMISI_UTANG'];

function taxConfig() {
  const mode = getSetting('tax_mode', 'NON_PKP');
  const approved = isApproved('T5.19');
  const rate = parseFloat(getSetting('tax_rate', '0.11')) || 0;
  if (!approved || mode === 'NON_PKP') return { mode: 'NON_PKP', rate: 0, active: false };
  return { mode, rate, active: true };
}
function computeTax(subtotal) {
  const t = taxConfig();
  if (!t.active) return { subtotal: round(subtotal), tax: 0, total: round(subtotal), rate: 0, mode: 'NON_PKP' };
  if (t.mode === 'PKP_INKLUSIF') {
    const total = round(subtotal);
    const dpp = round(total / (1 + t.rate));
    return { subtotal: dpp, tax: total - dpp, total, rate: t.rate, mode: t.mode };
  }
  const dpp = round(subtotal);
  const tax = round(dpp * t.rate);
  return { subtotal: dpp, tax, total: dpp + tax, rate: t.rate, mode: t.mode };
}

const ROLES = ['owner', 'admin', 'ops', 'docs', 'finance', 'mitra', 'klien'];
const ADMIN_ROLES = ['owner', 'admin', 'ops', 'docs', 'finance'];
const FINANCE_ROLES = ['owner', 'admin', 'finance'];
const DOC_ROLES = ['owner', 'admin', 'docs', 'ops'];
const SENSITIVE_CATS = ['KTP', 'KK', 'DATA_PENGURUS', 'SYARAT_PORTAL'];

function can(user, perm) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  const map = {
    admin: ['*'],
    ops: ['lead', 'client', 'order', 'stage', 'doc.upload', 'doc.view', 'ticket', 'partner.read', 'service.read', 'vendor.read'],
    docs: ['doc.*', 'client.read', 'order.read', 'ticket'],
    finance: ['invoice.*', 'payment.*', 'expense.*', 'report.*', 'client.read', 'order.read', 'vendor.*', 'period.lock'],
    mitra: ['portal.mitra'],
    klien: ['portal.klien']
  };
  const list = map[user.role] || [];
  if (list.includes('*')) return true;
  return list.some(p => p === perm || (p.endsWith('.*') && perm.startsWith(p.slice(0, -1))));
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Belum masuk' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Akses ditolak untuk peran Anda' });
    next();
  };
}
function requireApproved(id, label) {
  return (req, res, next) => {
    if (isApproved(id)) return next();
    res.status(423).json({ error: `Terkunci: ${label}. Keputusan Owner (${id}) belum disetujui. Konfigurasi aman aktif.`, blocker: id });
  };
}

function clientScope(user) {
  if (ADMIN_ROLES.includes(user.role)) return null;
  if (user.role === 'klien') return user.client_id;
  return null;
}
function partnerOrderFilter(user) {
  if (user.role === 'mitra') return { sql: ' AND o.partner_id=? ', args: [user.partner_id] };
  if (user.role === 'klien') return { sql: ' AND o.client_id=? ', args: [user.client_id] };
  return { sql: '', args: [] };
}
function canSeeDocument(user, doc) {
  if (!doc) return false;
  if (['owner', 'admin'].includes(user.role)) return true;
  if (user.role === 'docs') return true;
  if (user.role === 'ops') return !SENSITIVE_CATS.includes(doc.category);
  if (user.role === 'finance') return ['INVOICE', 'KUITANSI', 'BUKTI_BAYAR'].includes(doc.category);
  if (user.role === 'klien') return doc.client_id === user.client_id && doc.rel_client === 1 && doc.archived === 0;
  if (user.role === 'mitra') {
    if (!doc.order_id) return false;
    const o = db.prepare('SELECT partner_id FROM orders WHERE id=?').get(doc.order_id);
    return o && o.partner_id === user.partner_id && doc.rel_partner === 1 && doc.archived === 0 && !SENSITIVE_CATS.includes(doc.category);
  }
  return false;
}

function shaFile(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function sniff(p) {
  const fd = fs.openSync(p, 'r'); const buf = Buffer.alloc(8); fs.readSync(fd, buf, 0, 8, 0); fs.closeSync(fd);
  if (buf.slice(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (buf[0] === 0x89 && buf.slice(1, 4).toString() === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  return null;
}
function storeFile(tmpPath, originalName, subdir = 'docs') {
  const mime = sniff(tmpPath);
  if (!mime) { fs.unlinkSync(tmpPath); const e = new Error('Tipe berkas tidak diizinkan. Gunakan PDF, PNG, atau JPG.'); e.status = 415; throw e; }
  const ext = mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg';
  const name = crypto.randomBytes(16).toString('hex') + ext;
  const dest = path.join(STORAGE_DIR, subdir, name);
  fs.renameSync(tmpPath, dest);
  return { path: dest, filename: originalName, mime, size: fs.statSync(dest).size, sha: shaFile(dest) };
}

module.exports = {
  rupiah, round, nextCode, nextSimple, audit, activity, notify, notifyRoles, post, balance, periodLocked,
  ACCOUNTS, taxConfig, computeTax, ROLES, ADMIN_ROLES, FINANCE_ROLES, DOC_ROLES, SENSITIVE_CATS,
  can, requireRole, requireApproved, clientScope, partnerOrderFilter, canSeeDocument, storeFile, shaFile, sniff
};