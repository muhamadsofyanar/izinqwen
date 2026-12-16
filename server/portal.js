'use strict';
const express = require('express');
const { db, now, today, addDays, getSetting } = require('./db');
const L = require('./lib');
const r = express.Router();
const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };

const CLIENT_VISIBLE_KINDS = ['internal', 'client', 'qa', 'third'];

function orderView(o, forRole) {
  const items = db.prepare('SELECT * FROM items WHERE order_id=?').all(o.id).map(it => {
    const stages = db.prepare('SELECT * FROM stages WHERE item_id=? ORDER BY idx').all(it.id)
      .filter(s => forRole === 'admin' || CLIENT_VISIBLE_KINDS.includes(s.kind))
      .map(s => ({ id: s.id, name: s.name, status: s.status, kind: s.kind, done_at: s.done_at, note: forRole === 'admin' ? s.note : s.client_note }));
    const done = stages.filter(s => s.status === 'done').length;
    return { id: it.id, name: it.name, status: it.status, due_at: it.due_at, progress: stages.length ? Math.round(done / stages.length * 100) : 0, stages, checks: forRole === 'admin' ? JSON.parse(it.checks) : undefined };
  });
  const invoices = db.prepare(`SELECT * FROM invoices WHERE order_id=? AND status!='void' AND ${forRole === 'mitra' ? "audience='mitra'" : "audience='klien'"}`).all(o.id)
    .map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=? ORDER BY idx').all(i.id) }));
  return { ...o, items, invoices };
}

r.get('/client/home', L.requireRole('klien'), wrap((req, res) => {
  const cid = req.user.client_id;
  const client = db.prepare('SELECT * FROM clients WHERE id=?').get(cid);
  const orders = db.prepare('SELECT * FROM orders WHERE client_id=? AND archived=0 ORDER BY id DESC').all(cid).map(o => orderView(o, 'klien'));
  const docs = db.prepare("SELECT id,title,category,doc_no,issued_at,expires_at,created_at FROM documents WHERE client_id=? AND rel_client=1 AND archived=0 ORDER BY id DESC").all(cid);
  const inv = db.prepare("SELECT * FROM invoices WHERE client_id=? AND audience='klien' AND status!='void' ORDER BY id DESC").all(cid)
    .map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=?').all(i.id) }));
  const due = inv.reduce((a, i) => a + i.terms.reduce((b, t) => b + (t.amount - t.paid), 0), 0);
  const paid = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE client_id=? AND status='verified'").get(cid).v;
  res.json({ client, entities: db.prepare('SELECT * FROM entities WHERE client_id=? AND archived=0').all(cid), orders, docs, invoices: inv, due, paid,
    brand: { phone: getSetting('brand_phone'), name: getSetting('brand_name') },
    tickets: db.prepare('SELECT * FROM tickets WHERE client_id=? ORDER BY id DESC').all(cid) });
}));
r.get('/client/orders/:id', L.requireRole('klien'), wrap((req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id=? AND client_id=?').get(req.params.id, req.user.client_id);
  if (!o) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
  res.json({ order: orderView(o, 'klien'), documents: db.prepare('SELECT id,title,category,doc_no,issued_at FROM documents WHERE order_id=? AND client_id=? AND rel_client=1 AND archived=0').all(o.id,o.client_id) });
}));
r.get('/client/documents', L.requireRole('klien'), wrap((req, res) => {
  res.json(folderRows(req.user));
}));
function folderRows(user) {
  const partner = user.role === 'mitra';
  return db.prepare(`SELECT d.id,d.title,d.category,d.doc_no,d.issued_at,d.expires_at,d.issuer,d.created_at,d.version,
    d.order_id,c.name client,o.code order_code, (SELECT group_concat(i.name, ' + ') FROM items i WHERE i.order_id=o.id) service_names
    FROM documents d JOIN clients c ON d.client_id=c.id LEFT JOIN orders o ON d.order_id=o.id AND o.client_id=d.client_id
    WHERE d.archived=0 AND ${partner ? 'o.partner_id=? AND d.rel_partner=1' : 'd.client_id=? AND d.rel_client=1'}
    ORDER BY d.id DESC`).all(partner ? user.partner_id : user.client_id)
    .filter(d => !partner || !L.SENSITIVE_CATS.includes(d.category));
}
r.get('/partner/documents', L.requireRole('mitra'), wrap((req,res) => res.json(folderRows(req.user))));
r.get('/client/billing', L.requireRole('klien'), wrap((req, res) => {
  const cid = req.user.client_id;
  res.json({
    invoices: db.prepare("SELECT * FROM invoices WHERE client_id=? AND audience='klien' AND status!='void' ORDER BY id DESC").all(cid)
      .map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=? ORDER BY idx').all(i.id) })),
    payments: db.prepare('SELECT id,code,amount,method,paid_at,status,note FROM payments WHERE client_id=? ORDER BY id DESC').all(cid)
  });
}));

r.get('/partner/home', L.requireRole('mitra'), wrap((req, res) => {
  const pid = req.user.partner_id;
  const partner = db.prepare('SELECT * FROM partners WHERE id=?').get(pid);
  const orders = db.prepare('SELECT o.*, c.name client FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.partner_id=? AND o.archived=0 ORDER BY o.id DESC').all(pid);
  const value = orders.reduce((a, o) => a + o.total, 0);
  const inv = db.prepare("SELECT * FROM invoices WHERE partner_id=? AND audience='mitra' AND status!='void' ORDER BY id DESC").all(pid)
    .map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=?').all(i.id) }));
  const due = inv.reduce((a, i) => a + i.terms.reduce((b, t) => b + (t.amount - t.paid), 0), 0);
  const paid = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE partner_id=? AND status='verified'").get(pid).v;
  const creditUsed = due;
  res.json({ partner, orders, value, due, paid, creditUsed, invoices: inv,
    payments: db.prepare('SELECT id,code,amount,paid_at,status FROM payments WHERE partner_id=? ORDER BY id DESC').all(pid),
    active: orders.filter(o => ['confirmed', 'in_progress', 'on_hold'].includes(o.status)).length,
    done: orders.filter(o => o.status === 'completed').length,
    commissionEnabled: require('./db').isApproved('T5.20') && partner.model==='komisi' });
}));
r.get('/partner/catalog', L.requireRole('mitra'), wrap((req, res) => {
  const rows = db.prepare(`SELECT s.id, s.code, s.name, s.category, s.duration_days, s.description, s.price public_price, s.rate_note,s.minimum,COALESCE(pp.price,(SELECT v.price FROM v15_prices v JOIN partners p ON p.tier=v.tier COLLATE NOCASE WHERE p.id=? AND v.service=s.id),s.partner_default) partner_price
    FROM services s LEFT JOIN partner_prices pp ON pp.service_id=s.id AND pp.partner_id=? WHERE s.archived=0 AND s.active=1 ORDER BY s.price IS NULL,s.sequence`).all(req.user.partner_id,req.user.partner_id);
  res.json(rows.map(x => ({ ...x, partner_price: x.public_price==null?null:(x.partner_price ?? x.public_price) })));
}));
r.get('/partner/orders/:id', L.requireRole('mitra'), wrap((req, res) => {
  const o = db.prepare('SELECT o.*, c.name client FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.id=? AND o.partner_id=?').get(req.params.id, req.user.partner_id);
  if (!o) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
  res.json({ order: orderView(o, 'mitra'), documents: db.prepare('SELECT id,title,category,issued_at FROM documents WHERE order_id=? AND client_id=? AND rel_partner=1 AND archived=0').all(o.id,o.client_id).filter(d=>!L.SENSITIVE_CATS.includes(d.category)) });
}));
r.post('/partner/orders', L.requireRole('mitra'), wrap((req, res) => {
  const b = req.body; const pid = req.user.partner_id;
  const partner = db.prepare('SELECT * FROM partners WHERE id=?').get(pid);
  if (partner.status !== 'active') return res.status(403).json({ error: 'Akun mitra nonaktif' });
  if (!b.client_name || !b.client_phone) return res.status(400).json({ error: 'Nama dan WhatsApp pelanggan wajib diisi' });
  if (!b.service_id) return res.status(400).json({ error: 'Layanan wajib dipilih' });
  const s = db.prepare('SELECT * FROM services WHERE archived=0 AND active=1 AND id=?').get(b.service_id);
  if(!s||s.price==null)return res.status(400).json({error:'Minta penawaran admin untuk paket ini.'});
  const pp = db.prepare('SELECT price FROM partner_prices WHERE partner_id=? AND service_id=?').get(pid, s.id);
  const price = require('./v15').price(pid,s);
  let client = db.prepare('SELECT * FROM clients WHERE phone=? AND archived=0').get(b.client_phone);
  let merged = false;
  if (client) merged = true;
  else client = { id: db.prepare('INSERT INTO clients(code,name,phone,email,address,status,source,partner_id,notes,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(L.nextSimple('KLN', 'clients', 'code'), b.client_name, b.client_phone, b.client_email || '', b.client_address || '', 'active', 'mitra', pid, 'Didaftarkan melalui portal mitra.', now()).lastInsertRowid };
  const open = db.prepare("SELECT COALESCE(SUM(t.amount-t.paid),0) v FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.partner_id=? AND i.status IN('issued','partial')").get(pid).v;
  if (partner.model === 'reseller' && partner.credit_limit > 0 && open + price > partner.credit_limit)
    return res.status(423).json({ error: `Batas kredit mitra terlampaui. Sisa kredit ${L.rupiah(Math.max(0, partner.credit_limit - open))}. Hubungi admin.` });
  const code = L.nextCode('ORD');
  const oid = db.prepare(`INSERT INTO orders(code,client_id,partner_id,model,channel,status,pic_id,ordered_at,due_at,total,notes,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(code, client.id, pid, partner.model, 'mitra', 'draft', null, today(), s.duration_days?addDays(today(), s.duration_days + 7):null, price, b.notes || '', now()).lastInsertRowid;
  const checks = JSON.parse(s.requirements).map(x => ({ ...x, done: false }));
  const iid = db.prepare('INSERT INTO items(order_id,service_id,name,price,cost,status,checks,due_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(oid, s.id, s.name, price, s.cost, 'pending', JSON.stringify(checks), s.duration_days?addDays(today(), s.duration_days):null, now()).lastInsertRowid;
  JSON.parse(s.workflow).forEach((w, i) => db.prepare('INSERT INTO stages(item_id,idx,name,kind,grp,status) VALUES(?,?,?,?,?,?)').run(iid, i + 1, w.name, w.kind, w.grp, i === 0 ? 'active' : 'pending'));
  L.activity(oid, req.user.id, `Pesanan diajukan mitra ${partner.code}.`, 'system');
  require('./ops16').assign(oid);
  L.audit(req, 'create', 'orders', oid, { code, partner: pid, merged });
  L.notifyRoles(['owner', 'admin'], 'Pesanan mitra baru', `${code} dari ${partner.name}`, `#/admin/orders/${oid}`);
  res.json({ id: oid, code, merged });
}));
r.get('/partner/billing', L.requireRole('mitra'), wrap((req, res) => {
  const pid = req.user.partner_id;
  res.json({ invoices: db.prepare("SELECT * FROM invoices WHERE partner_id=? AND audience='mitra' AND status!='void' ORDER BY id DESC").all(pid)
      .map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=?').all(i.id) })),
    payments: db.prepare('SELECT id,code,amount,paid_at,status,note FROM payments WHERE partner_id=? ORDER BY id DESC').all(pid) });
}));

r.post('/tickets', L.requireRole('klien', 'mitra', ...L.ADMIN_ROLES), wrap((req, res) => {
  const u = req.user; const b = req.body;
  const id = db.prepare('INSERT INTO tickets(client_id,partner_id,order_id,subject,body,status,created_at) VALUES(?,?,?,?,?,?,?)')
    .run(u.role === 'klien' ? u.client_id : (b.client_id || null), u.role === 'mitra' ? u.partner_id : null, b.order_id || null, b.subject, b.body, 'open', now()).lastInsertRowid;
  L.notifyRoles(['owner', 'admin'], 'Pertanyaan baru', b.subject, '#/admin/tickets');
  L.audit(req, 'create', 'tickets', id, { subject: b.subject });
  res.json({ id });
}));

module.exports = r;