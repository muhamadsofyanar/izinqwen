'use strict';
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { db, now, today, addDays, getSetting, setSetting, blockers, isApproved, STORAGE_DIR } = require('./db');
const L = require('./lib');
const P = require('./pdf');


const r = express.Router();
require('./integrations').routes(r);
const upload = multer({ dest: path.join(STORAGE_DIR, 'tmp'), limits: { fileSize: (Number(process.env.MAX_UPLOAD_MB) || 15) * 1024 * 1024 } });
const ctx = () => ({ db, now, today, addDays, users: { OWNER: 1, OPS: 3 }, vendors: {} });
const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };
const admin = L.requireRole(...L.ADMIN_ROLES);
const fin = L.requireRole(...L.FINANCE_ROLES);

require("./work")(r,wrap);
require('./workspace')(r,wrap);
/* ---------- bootstrap ---------- */
r.get('/bootstrap', wrap((req, res) => {
  const u = req.user;
  const menus = {
    owner: ['dashboard', 'website', 'leads', 'clients', 'board', 'orders', 'documents', 'invoices', 'payments', 'finance', 'reports', 'partners', 'vendors', 'services', 'users', 'tickets', 'audit', 'settings'],
    admin: ['dashboard', 'website', 'leads', 'clients', 'board', 'orders', 'documents', 'invoices', 'payments', 'finance', 'reports', 'partners', 'vendors', 'services', 'tickets', 'audit', 'settings'],
    ops: ['dashboard', 'leads', 'clients', 'board', 'orders', 'documents', 'tickets'],
    docs: ['dashboard', 'board', 'documents', 'orders', 'clients', 'tickets'],
    finance: ['dashboard', 'invoices', 'payments', 'finance', 'reports', 'clients', 'vendors'],
    mitra: ['m-home', 'm-catalog', 'm-submit', 'm-orders', 'm-documents', 'm-billing', 'm-help'],
    klien: ['c-home', 'c-orders', 'c-documents', 'c-billing', 'c-help']
  };
  for(const role of L.ADMIN_ROLES) {
    const list=menus[role];
    if(list.includes('board'))list.splice(list.indexOf('board')+1,0,'tasks','schedule');
    list.push('team');
    if(list.includes('settings'))list.push('channels');
    list.push('account');
  }
  menus.klien.push('c-account');menus.mitra.push('m-account');
  res.json({
    user: { id: u.id, name: u.name, email: u.email, role: u.role, client_id: u.client_id, partner_id: u.partner_id },
    gateway: require('./integrations').mode(), menus: menus[u.role] || [], settings: { brand: getSetting('brand_name'), phone: getSetting('brand_phone'), email: getSetting('brand_email'), address: getSetting('brand_address'), tax: L.taxConfig(), dp: Number(getSetting('dp_percent', 50)) },
    blockers: blockers(), notifications: db.prepare('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 20').all(u.id),
    unread: db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read=0').get(u.id).n
  });
}));
r.post('/notifications/read', wrap((req, res) => { db.prepare('UPDATE notifications SET read=1 WHERE user_id=?').run(req.user.id); res.json({ ok: true }); }));

/* ---------- dashboard ---------- */
r.get('/dashboard', admin, wrap((req, res) => {
  const q = (s, ...a) => db.prepare(s).get(...a).n;
  const rev = L.balance('PENDAPATAN').credit - L.balance('PENDAPATAN').debit;
  const cash = L.balance('KAS').net;
  const ar = L.balance('PIUTANG').net;
  const ap = L.balance('UTANG').credit - L.balance('UTANG').debit;
  const hpp = L.balance('HPP').net, opex = L.balance('OPEX').net;
  const omzet = db.prepare("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status!='cancelled'").get().v;
  const paid = db.prepare("SELECT COALESCE(SUM(amount),0) v FROM payments WHERE status='verified'").get().v;
  const monthly = db.prepare(`SELECT substr(date,1,7) m, SUM(CASE WHEN account='PENDAPATAN' THEN credit-debit ELSE 0 END) rev,
    SUM(CASE WHEN account='KAS' THEN debit-credit ELSE 0 END) cash FROM journal GROUP BY m ORDER BY m`).all();
  const byService = db.prepare(`SELECT i.name, COUNT(*) n, SUM(i.price) v FROM items i JOIN orders o ON o.id=i.order_id
    WHERE o.status!='cancelled' GROUP BY i.name ORDER BY v DESC LIMIT 6`).all();
  const queue = {
    verify: db.prepare("SELECT COUNT(*) n FROM payments WHERE status='pending'").get().n,
    hold: db.prepare("SELECT COUNT(*) n FROM orders WHERE status='on_hold'").get().n,
    qa: db.prepare("SELECT COUNT(*) n FROM documents WHERE state='review'").get().n,
    overdue: db.prepare("SELECT COUNT(*) n FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.status IN('issued','partial') AND t.amount>t.paid AND t.due_at<?").get(today()).n,
    leads: db.prepare("SELECT COUNT(*) n FROM leads WHERE status IN('lead_baru','dihubungi')").get().n
  };
  const partners = db.prepare(`SELECT p.name, p.code, COUNT(o.id) orders, COALESCE(SUM(o.total),0) value
    FROM partners p LEFT JOIN orders o ON o.partner_id=p.id GROUP BY p.id ORDER BY value DESC`).all();
  res.json({
    kpi: { leads: q('SELECT COUNT(*) n FROM leads WHERE archived=0'), clients: q('SELECT COUNT(*) n FROM clients WHERE archived=0'),
      orders: q("SELECT COUNT(*) n FROM orders WHERE archived=0"), progress: q("SELECT COUNT(*) n FROM orders WHERE status='in_progress'"),
      done: q("SELECT COUNT(*) n FROM orders WHERE status='completed'"), hold: queue.hold, omzet, paid, ar, ap,
      expense: hpp + opex, revenue: rev, profit: rev - hpp - opex, cash, margin: omzet ? Math.round(((omzet - hpp) / omzet) * 100) : 0 },
    queue, monthly, byService, partners,
    recent: db.prepare('SELECT a.*, u.name user FROM activity a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 12').all(),
    holds: db.prepare("SELECT o.code,o.hold_reason,c.name client FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.status='on_hold'").all()
  });
}));

/* ---------- generic CRUD ---------- */
function crud(name, table, fields, opts = {}) {
  const roles = opts.roles || L.ADMIN_ROLES;
  r.get(`/${name}`, L.requireRole(...roles), wrap((req, res) => {
    let sql = `SELECT * FROM ${table} WHERE archived=0`; const args = [];
    if (req.user.role === 'mitra' && opts.partnerScope) { sql += ' AND partner_id=?'; args.push(req.user.partner_id); }
    if (req.query.q) { const like = `%${req.query.q}%`; sql += ` AND (${opts.search.map(f => `${f} LIKE ?`).join(' OR ')})`; opts.search.forEach(() => args.push(like)); }
    sql += ' ORDER BY id DESC LIMIT 500';
    res.json(db.prepare(sql).all(...args));
  }));
  r.post(`/${name}`, L.requireRole(...(opts.writeRoles || roles)), wrap((req, res) => {
    if(name==='services'){
      const b=req.body;
      b.code=String(b.code||'').toUpperCase().trim();
      if(!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(b.code)||![b.name,b.category].every(x=>typeof x==='string'&&x.trim()&&x.length<=150)||![b.price,b.minimum,b.partner_default].every(x=>Number.isSafeInteger(x)&&x>0)||b.partner_default>b.minimum||b.minimum>b.price)
        return res.status(400).json({error:'Periksa kode, nama, kategori dan harga. Mitra ≤ minimum ≤ publik.'});
      if(db.prepare('SELECT id FROM services WHERE code=?').get(b.code))return res.status(409).json({error:'Kode sudah digunakan.'});
      Object.assign(b,{workflow:JSON.stringify(require('./db').WF.ringkas),requirements:'[]',active:1,rate_note:'Per paket',cost:0,duration_days:0,description:String(b.description||'')});
    }
    const vals = fields.map(f => req.body[f] ?? (f === 'created_at' ? now() : null));
    const info = db.prepare(`INSERT INTO ${table}(${fields.join(',')}) VALUES(${fields.map(() => '?').join(',')})`).run(...vals);
    L.audit(req, 'create', table, info.lastInsertRowid, req.body);
    res.json({ id: info.lastInsertRowid });
  }));
  r.put(`/${name}/:id`, L.requireRole(...(opts.writeRoles || roles)), wrap((req, res) => {
    if(name==='services'){
      const row={...db.prepare('SELECT * FROM services WHERE id=?').get(req.params.id),...req.body};
      const values=[row.price,row.partner_default,row.minimum];
      if(!(row.sequence===999 && row.partner_default==null && row.minimum==null && Number.isSafeInteger(row.price)&&row.price>0)&&!values.every(n=>n==null)&&(!values.every(n=>Number.isSafeInteger(n)&&n>0)||row.minimum>row.price||row.partner_default>row.minimum))
        return res.status(400).json({error:'Isi ketiga harga positif dengan urutan mitra ≤ minimum ≤ publik, atau kosongkan semuanya untuk penawaran.'});
      if(!row.name?.trim()||!row.category?.trim()||[row.cost,row.duration_days].some(n=>n!=null&&(!Number.isSafeInteger(n)||n<0)))return res.status(400).json({error:'Periksa nama, kategori, HPP dan durasi.'});
    }
    const f = fields.filter(x => x !== 'created_at' && req.body[x] !== undefined);
    if (!f.length) return res.json({ ok: true });
    db.prepare(`UPDATE ${table} SET ${f.map(x => `${x}=?`).join(',')} WHERE id=?`).run(...f.map(x => req.body[x]), req.params.id);
    L.audit(req, 'update', table, req.params.id, req.body);
    res.json({ ok: true });
  }));
  r.delete(`/${name}/:id`, L.requireRole('owner', 'admin'), wrap((req, res) => {
    db.prepare(`UPDATE ${table} SET archived=1 WHERE id=?`).run(req.params.id);
    L.audit(req, 'archive', table, req.params.id, {});
    res.json({ ok: true, undo: `/api/${name}/${req.params.id}/restore` });
  }));
  r.post(`/${name}/:id/restore`, L.requireRole('owner', 'admin'), wrap((req, res) => {
    db.prepare(`UPDATE ${table} SET archived=0 WHERE id=?`).run(req.params.id);
    L.audit(req, 'restore', table, req.params.id, {});
    res.json({ ok: true });
  }));
}

crud('leads', 'leads', ['name', 'phone', 'email', 'source', 'service_id', 'offer', 'status', 'notes', 'partner_id', 'created_at'], { search: ['name', 'phone', 'email'], writeRoles: ['owner', 'admin', 'ops'] });
crud('clients', 'clients', ['code', 'name', 'phone', 'email', 'address', 'status', 'source', 'partner_id', 'notes', 'created_at'], { search: ['name', 'phone', 'email', 'code'], writeRoles: ['owner', 'admin', 'ops'] });
crud('partners', 'partners', ['code', 'name', 'pic', 'phone', 'email', 'tier', 'model', 'credit_limit', 'status', 'created_at'], { search: ['name', 'code', 'pic'], roles: ['owner', 'admin', 'finance', 'ops'], writeRoles: ['owner', 'admin'] });
crud('vendors', 'vendors', ['name', 'kind', 'phone', 'notes', 'status'], { search: ['name', 'kind'], roles: ['owner', 'admin', 'finance', 'ops'], writeRoles: ['owner', 'admin', 'finance'] });
crud('services', 'services', ['code', 'name', 'category', 'partner_default', 'minimum', 'rate_note', 'price', 'cost', 'duration_days', 'description', 'requirements', 'workflow', 'active'], { search: ['name', 'code', 'category'], roles: L.ADMIN_ROLES, writeRoles: ['owner', 'admin'] });

r.get('/entities', admin, wrap((req, res) => {
  const cid = req.query.client_id;
  res.json(cid ? db.prepare('SELECT * FROM entities WHERE archived=0 AND client_id=?').all(cid) : db.prepare('SELECT * FROM entities WHERE archived=0').all());
}));
r.post('/entities', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const b = req.body;
  const id = db.prepare('INSERT INTO entities(client_id,kind,name,status,npwp,nib,data,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(b.client_id, b.kind, b.name, b.status || 'proses', b.npwp || '', b.nib || '', JSON.stringify(b.data || {}), now()).lastInsertRowid;
  L.audit(req, 'create', 'entities', id, b); res.json({ id });
}));
r.put('/entities/:id', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const b = req.body;
  db.prepare('UPDATE entities SET kind=?,name=?,status=?,npwp=?,nib=?,data=? WHERE id=?')
    .run(b.kind, b.name, b.status, b.npwp || '', b.nib || '', JSON.stringify(b.data || {}), req.params.id);
  L.audit(req, 'update', 'entities', req.params.id, b); res.json({ ok: true });
}));

r.post('/leads/:id/convert', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const lead = db.prepare('SELECT * FROM leads WHERE id=?').get(req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead tidak ditemukan' });
  const dup = db.prepare('SELECT * FROM clients WHERE phone=? AND archived=0').get(lead.phone);
  let clientId = dup?.id;
  if (!clientId) {
    clientId = db.prepare('INSERT INTO clients(code,name,phone,email,address,status,source,partner_id,notes,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(L.nextSimple('KLN', 'clients', 'code'), lead.name, lead.phone, lead.email || '', '', 'active', lead.source, lead.partner_id || null, lead.notes || '', now()).lastInsertRowid;
  }
  db.prepare("UPDATE leads SET status='closing', client_id=? WHERE id=?").run(clientId, lead.id);
  L.audit(req, 'convert', 'leads', lead.id, { client_id: clientId, merged: !!dup });
  res.json({ client_id: clientId, merged: !!dup });
}));

r.get('/clients/:id/detail', admin, wrap((req, res) => {
  const id = req.params.id;
  res.json({
    client: db.prepare('SELECT * FROM clients WHERE id=?').get(id),
    entities: db.prepare('SELECT * FROM entities WHERE client_id=? AND archived=0').all(id),
    orders: db.prepare('SELECT * FROM orders WHERE client_id=? AND archived=0 ORDER BY id DESC').all(id),
    invoices: db.prepare('SELECT * FROM invoices WHERE client_id=? ORDER BY id DESC').all(id),
    payments: db.prepare('SELECT * FROM payments WHERE client_id=? ORDER BY id DESC').all(id),
    documents: db.prepare('SELECT d.id,d.title,d.category,d.state,d.rel_client,d.created_at,d.order_id,o.code order_code, (SELECT group_concat(i.name, \' + \') FROM items i WHERE i.order_id=o.id) service_names FROM documents d LEFT JOIN orders o ON o.id=d.order_id WHERE d.client_id=? AND d.archived=0').all(id).filter(x => L.canSeeDocument(req.user,x)),
    tickets: db.prepare('SELECT * FROM tickets WHERE client_id=? ORDER BY id DESC').all(id)
  });
}));

/* ---------- orders ---------- */
r.get('/orders', admin, wrap((req, res) => {
  let sql = `SELECT o.*, c.name client, p.name partner, p.code partner_code, u.name pic,
    (SELECT COALESCE(SUM(t.amount-t.paid),0) FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.order_id=o.id AND i.status!='void') outstanding
    FROM orders o JOIN clients c ON c.id=o.client_id LEFT JOIN partners p ON p.id=o.partner_id LEFT JOIN users u ON u.id=o.pic_id WHERE o.archived=0`;
  const args = [];
  if (req.query.status) { sql += ' AND o.status=?'; args.push(req.query.status); }
  if (req.query.q) { sql += ' AND (o.code LIKE ? OR c.name LIKE ?)'; args.push(`%${req.query.q}%`, `%${req.query.q}%`); }
  sql += ' ORDER BY o.id DESC LIMIT 300';
  res.json(db.prepare(sql).all(...args));
}));

r.get('/orders/:id', admin, wrap((req, res) => {
  const o = db.prepare(`SELECT o.*, c.name client, c.phone client_phone, p.name partner, p.code partner_code, e.name entity
    FROM orders o JOIN clients c ON c.id=o.client_id LEFT JOIN partners p ON p.id=o.partner_id LEFT JOIN entities e ON e.id=o.entity_id WHERE o.id=?`).get(req.params.id);
  if (!o) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
  const items = db.prepare('SELECT * FROM items WHERE order_id=?').all(o.id).map(it => ({
    ...it, checks: JSON.parse(it.checks || '[]'),
    stages: db.prepare('SELECT s.*, u.name assignee FROM stages s LEFT JOIN users u ON u.id=s.assignee_id WHERE item_id=? ORDER BY idx').all(it.id)
  }));
  res.json({
    order: o, items, required: require("./work").required(o.id),
    invoices: db.prepare('SELECT * FROM invoices WHERE order_id=? ORDER BY id DESC').all(o.id).map(i => ({ ...i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=? ORDER BY idx').all(i.id) })),
    documents: db.prepare('SELECT id,title,category,state,rel_client,rel_partner,version,created_at FROM documents WHERE order_id=? AND archived=0').all(o.id).filter(x => L.canSeeDocument(req.user,x)),
    expenses: db.prepare('SELECT e.*, v.name vendor FROM expenses e LEFT JOIN vendors v ON v.id=e.vendor_id WHERE e.order_id=?').all(o.id),
    activity: db.prepare('SELECT a.*, u.name user FROM activity a LEFT JOIN users u ON u.id=a.user_id WHERE a.order_id=? ORDER BY a.id DESC').all(o.id),
    payments: db.prepare(`SELECT DISTINCT p.* FROM payments p JOIN allocations a ON a.payment_id=p.id JOIN terms t ON t.id=a.term_id JOIN invoices i ON i.id=t.invoice_id WHERE i.order_id=?`).all(o.id)
  });
}));

r.post('/orders', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const b = req.body;
  if(b.offerId){
   require('./core16').guard('crm');
   const offer=db.prepare('SELECT q.*,l.client_id FROM ih16_quotes q JOIN leads l ON l.id=q.lead WHERE q.id=?').get(b.offerId);
   if(req.user.role!=='owner'||!offer||offer.oid||offer.until<today()||!offer.client_id)return res.status(409).json({error:'Periksa penawaran dan konversi klien'});
   Object.assign(b,{client_id:offer.client_id,items:JSON.parse(offer.items),partner_id:null,entity_id:null,voucher:''});
  }
  const client = db.prepare('SELECT * FROM clients WHERE id=?').get(b.client_id);
  if (!client) return res.status(400).json({ error: 'Klien wajib dipilih (D1.1)' });
  if (!b.items?.length) return res.status(400).json({ error: 'Minimal satu item layanan (D1.2)' });
  const partner = b.partner_id ? db.prepare('SELECT * FROM partners WHERE id=?').get(b.partner_id) : null;
  if (partner && partner.status !== 'active') return res.status(400).json({ error: 'Mitra nonaktif tidak dapat menerima pesanan baru' });
  const promo=require('./ops16').promo(b.voucher,b.items);
  if(b.voucher&&(partner||promo.voucher!==b.voucher||promo.until<today()))return res.status(400).json({error:'Voucher tidak berlaku atau pesanan melalui mitra'});
  let total = 0;
  const priced = b.items.map(it => {
    const s = db.prepare('SELECT * FROM services WHERE id=?').get(it.service_id);
    if(!s||!s.active||s.archived)return {invalid:true};
    let price = it.price;
    if (price == null) {
      const pp = partner && db.prepare('SELECT price FROM partner_prices WHERE partner_id=? AND service_id=?').get(partner.id, s.id);
      price = pp ? pp.price : partner ? require('./v15').price(partner.id,s) : s.price;
    }
    if(b.voucher){
      if(!s.price||Number(price)!==s.price)return {invalid:true};
      price=Math.max(s.minimum||1,s.price-Math.floor(s.price*Number(promo.discount)/100));
    }
    if(!Number.isSafeInteger(Number(price))||Number(price)<=0||(!partner&&Number(price)<s.minimum))return {invalid:true};
    total += Number(price);
    return { s, price: Number(price) };
  });
  if(priced.some(x=>x.invalid))return res.status(400).json({error:'Periksa paket aktif, harga penawaran, dan batas jual minimum untuk pelanggan.'});
  if (partner && partner.model === 'reseller' && partner.credit_limit > 0) {
    const open = db.prepare(`SELECT COALESCE(SUM(t.amount-t.paid),0) v FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.partner_id=? AND i.status IN('issued','partial')`).get(partner.id).v;
    if (open + total > partner.credit_limit && req.user.role !== 'owner')
      return res.status(423).json({ error: `Batas kredit mitra terlampaui (terpakai ${L.rupiah(open)} + ${L.rupiah(total)} > ${L.rupiah(partner.credit_limit)}). Perlu persetujuan Owner.` });
  }
  const result=db.transaction(()=>{
  const code = L.nextCode('ORD');
  const oid = db.prepare(`INSERT INTO orders(code,client_id,entity_id,partner_id,model,channel,status,pic_id,ordered_at,due_at,total,notes,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(code, b.client_id, b.entity_id || null, b.partner_id || null,
    partner ? partner.model : 'langsung', partner ? 'mitra' : 'langsung', 'draft', req.user.id, today(), b.due_at || addDays(today(), 21), total, b.notes || '', now()).lastInsertRowid;
  for (const { s, price } of priced) {
    const checks = JSON.parse(s.requirements).map(x => ({ ...x, done: false }));
    const iid = db.prepare('INSERT INTO items(order_id,service_id,name,price,cost,status,checks,due_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(oid, s.id, s.name, price, s.cost, 'pending', JSON.stringify(checks), s.duration_days?addDays(today(), s.duration_days):null, now()).lastInsertRowid;
    JSON.parse(s.workflow).forEach((w, i) => db.prepare('INSERT INTO stages(item_id,idx,name,kind,grp,status) VALUES(?,?,?,?,?,?)')
      .run(iid, i + 1, w.name, w.kind, w.grp, i === 0 ? 'active' : 'pending'));
  }
  L.activity(oid, req.user.id, `Pesanan ${code} dibuat dengan ${priced.length} item.`, 'system');
  L.audit(req, 'create', 'orders', oid, { code, total, voucher:b.voucher||null });
  L.notifyRoles(['owner', 'admin'], 'Pesanan baru', `${code} — ${client.name}`, `#/admin/orders/${oid}`);
  if(b.offerId)db.prepare('UPDATE ih16_quotes SET oid=? WHERE id=? AND oid IS NULL').run(oid,b.offerId);
  if(b.voucher)db.prepare('INSERT INTO ih16_redemptions VALUES(?,?)').run(oid,b.voucher);
  require('./ops16').assign(oid);
  return {id:oid,code};
  })();
  res.json(result);
}));

r.post(['/orders/:id/transition','/board/:id/transition'], L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(req.params.id);
  const to = req.body.to, reason = req.body.reason || '';
  if (!o || o.archived) return res.status(404).json({error:'Pesanan tidak tersedia.'});
  if(req.path.startsWith('/board/')){
    if(req.body.from!==o.status)return res.status(409).json({error:'Status telah berubah. Muat ulang papan.'});
    if(to==='cancelled'||(to==='on_hold'&&!String(reason).trim()))return res.status(400).json({error:'Periksa tujuan dan alasan penundaan.'});
    if(to==='completed'){
      const missing=require('./work').required(o.id).filter(cat=>!db.prepare("SELECT 1 FROM documents WHERE order_id=? AND category=? AND archived=0 AND hold=0 AND state='released'").get(o.id,cat));
      if(missing.length)return res.status(400).json({error:'Hasil belum dirilis atau ditahan: '+missing.join(', ')});
      if(db.prepare("SELECT 1 FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.order_id=? AND i.status!='void' AND t.amount>t.paid").get(o.id))
        return res.status(400).json({error:'Masih ada termin yang belum lunas.'});
    }
  }
  const allowed = {
    draft: ['confirmed', 'cancelled'], confirmed: ['in_progress', 'on_hold', 'cancelled'],
    in_progress: ['on_hold', 'completed', 'cancelled'], on_hold: ['in_progress', 'cancelled'],
    completed: [], cancelled: []
  };
  if (!allowed[o.status]?.includes(to)) return res.status(400).json({ error: `Transisi ${o.status} → ${to} tidak diizinkan (S2.1)` });
  if (to === 'in_progress' && o.status === 'confirmed') {
    const paid = db.prepare(`SELECT COALESCE(SUM(t.paid),0) v FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.order_id=?`).get(o.id).v;
    if (paid <= 0 && req.user.role !== 'owner') return res.status(400).json({ error: 'Produksi dimulai setelah DP terverifikasi. Owner dapat memberi pengecualian.' });
  }
  if (to === 'on_hold' && !reason) return res.status(400).json({ error: 'Alasan penundaan wajib diisi (S2.2)' });
  if (to === 'completed') {
    const undone = db.prepare("SELECT COUNT(*) n FROM items WHERE order_id=? AND status!='done'").get(o.id).n;
    if (undone) return res.status(400).json({ error: `${undone} item belum selesai. Selesaikan seluruh tahap terlebih dahulu.` });
  }
  if (to === 'cancelled') {
    const paid = db.prepare(`SELECT COALESCE(SUM(t.paid),0) v FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.order_id=?`).get(o.id).v;
    if (paid > 0 && !isApproved('T5.17')) return res.status(423).json({ error: 'Pesanan sudah menerima pembayaran. Pembatalan dengan refund terkunci sampai kebijakan biaya hangus (T5.17) disetujui Owner.', blocker: 'T5.17' });
  }
  db.prepare('UPDATE orders SET status=?, hold_reason=?, completed_at=? WHERE id=?')
    .run(to, to === 'on_hold' ? reason : null, to === 'completed' ? today() : o.completed_at, o.id);
  if (to === 'completed') {
    const inv = db.prepare("SELECT COALESCE(SUM(subtotal),0) v FROM invoices WHERE order_id=? AND status!='void'").get(o.id).v;
    const already = L.balance('PENDAPATAN').credit;
    if (inv > 0) L.post(today(), o.code, [['DITERIMA_DIMUKA', inv, 0], ['PENDAPATAN', 0, inv]], `Pengakuan pendapatan ${o.code}`);
  }
  L.activity(o.id, req.user.id, `Status pesanan: ${o.status} → ${to}${reason ? ' (' + reason + ')' : ''}`, 'status');
  L.audit(req, 'transition', 'orders', o.id, { from: o.status, to, reason });
  const cl = db.prepare('SELECT id FROM users WHERE client_id=? AND role=\'klien\'').get(o.client_id);
  if (cl) L.notify(cl.id, 'Status pesanan diperbarui', `${o.code}: ${to}`, `#/klien/orders/${o.id}`);
  res.json({ ok: true });
}));

r.post('/items/:id/check', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const it = db.prepare('SELECT * FROM items WHERE id=?').get(req.params.id);
  const checks = JSON.parse(it.checks).map(c => c.key === req.body.key ? { ...c, done: !!req.body.done, by: req.user.id, at: now() } : c);
  db.prepare('UPDATE items SET checks=? WHERE id=?').run(JSON.stringify(checks), it.id);
  const all = checks.filter(c => c.required).every(c => c.done);
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(it.order_id);
  if (all && !o.data_complete_at) {
    db.prepare('UPDATE orders SET data_complete_at=? WHERE id=?').run(today(), o.id);
    L.activity(o.id, req.user.id, 'Gerbang kelengkapan data terpenuhi. SLA mulai dihitung (S2.9).', 'gate');
    L.notifyRoles(['owner', 'admin', 'ops'], 'Data lengkap', `${o.code} siap diproduksi.`, `#/admin/orders/${o.id}`);
  }
  if (!all && o.data_complete_at) db.prepare('UPDATE orders SET data_complete_at=NULL WHERE id=?').run(o.id);
  L.audit(req, 'check', 'items', it.id, req.body);
  res.json({ complete: all });
}));

r.post('/stages/:id/advance', L.requireRole('owner', 'admin', 'ops'), wrap((req, res) => {
  const st = db.prepare('SELECT * FROM stages WHERE id=?').get(req.params.id);
  const it = db.prepare('SELECT * FROM items WHERE id=?').get(st.item_id);
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(it.order_id);
  if (st.kind === 'client' && !o.data_complete_at) return res.status(400).json({ error: 'Tahap data klien memerlukan checklist lengkap sebelum diselesaikan (S2.8).' });
  if (req.body.action === 'wait') {
    db.prepare("UPDATE stages SET status='waiting', waiting_since=?, note=? WHERE id=?").run(now(), req.body.note || '', st.id);
    L.activity(o.id, req.user.id, `${st.name}: menunggu pihak ketiga.`, 'wait');
  } else if (req.body.action === 'revision') {
    db.prepare("UPDATE stages SET status='revision', note=? WHERE id=?").run(req.body.note || '', st.id);
    L.activity(o.id, req.user.id, `${st.name}: perlu revisi — ${req.body.note || ''}`, 'revision');
  } else {
    db.prepare("UPDATE stages SET status='done', done_at=?, note=?, client_note=?, assignee_id=? WHERE id=?")
      .run(now(), req.body.note || '', req.body.client_note || '', req.user.id, st.id);
    const next = db.prepare('SELECT * FROM stages WHERE item_id=? AND grp>? ORDER BY grp,idx LIMIT 1').get(st.item_id, st.grp);
    if (next) db.prepare("UPDATE stages SET status='active', started_at=? WHERE item_id=? AND grp=? AND status='pending'").run(now(), st.item_id, next.grp);
    const remain = db.prepare("SELECT COUNT(*) n FROM stages WHERE item_id=? AND status!='done'").get(st.item_id).n;
    db.prepare('UPDATE items SET status=? WHERE id=?').run(remain === 0 ? 'done' : 'in_progress', st.item_id);
    if (remain === 0) {
      const others = db.prepare("SELECT COUNT(*) n FROM items WHERE order_id=? AND status!='done'").get(o.id).n;
      if (others === 0) L.activity(o.id, req.user.id, 'Seluruh item selesai. Pesanan siap diselesaikan.', 'done');
    }
    L.activity(o.id, req.user.id, `${st.name} selesai.`, 'stage');
    const cl = db.prepare('SELECT id FROM users WHERE client_id=? AND role=\'klien\'').get(o.client_id);
    const partner=o.partner_id && db.prepare("SELECT id FROM users WHERE partner_id=? AND role='mitra'").get(o.partner_id);
    if(partner)L.notify(partner.id,'Progres pesanan',o.code+' diperbarui','#/mitra/orders/'+o.id);
    if (cl) L.notify(cl.id, 'Progres pesanan', `${o.code}: ${st.name} selesai.`, `#/klien/orders/${o.id}`);
  }
  if(req.body.action==='revision')L.notifyRoles(['owner','admin','docs'],'Revisi pekerjaan',o.code,'#/admin/orders/'+o.id);
  L.audit(req, 'stage', 'stages', st.id, req.body);
  res.json({ ok: true });
}));

/* ---------- documents ---------- */
r.get('/documents', admin, wrap((req, res) => {
  let sql = `SELECT d.*, c.name client, o.code order_code, (SELECT group_concat(i.name, ' + ') FROM items i WHERE i.order_id=o.id) service_names FROM documents d LEFT JOIN clients c ON c.id=d.client_id LEFT JOIN orders o ON o.id=d.order_id WHERE d.archived=0`;
  const args = [];
  if (req.user.role === 'ops') sql += ` AND d.category NOT IN (${L.SENSITIVE_CATS.map(() => '?').join(',')})`, args.push(...L.SENSITIVE_CATS);
  if (req.user.role === 'finance') sql += " AND d.category IN ('INVOICE','KUITANSI','BUKTI_BAYAR')";
  if (req.query.q) { sql += ' AND (d.title LIKE ? OR d.doc_no LIKE ? OR c.name LIKE ?)'; args.push(...[1, 2, 3].map(() => `%${req.query.q}%`)); }
  if (req.query.category) { sql += ' AND d.category=?'; args.push(req.query.category); }
  if (req.query.state) { sql += ' AND d.state=?'; args.push(req.query.state); }
  sql += ' ORDER BY d.id DESC';
  res.json(db.prepare(sql).all(...args));
}));

r.post('/documents', L.requireRole('owner', 'admin', 'docs', 'ops'), upload.single('file'), wrap((req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Berkas wajib diunggah' });
  const b = req.body;
  const linked = b.order_id && db.prepare('SELECT client_id FROM orders WHERE id=?').get(b.order_id);
  if ((b.order_id && (!linked || (b.client_id && Number(b.client_id)!==linked.client_id))) ||
      (b.item_id && !db.prepare('SELECT id FROM items WHERE id=? AND order_id=?').get(b.item_id,b.order_id || null))) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({error:'Pesanan, layanan dan klien tidak sesuai.'});
  }
  const stored = L.storeFile(req.file.path, req.file.originalname);
  let finalPath = stored.path, mime = stored.mime, size = stored.size, sha = stored.sha;
  if (mime !== 'application/pdf') {
    const pdfPath = stored.path.replace(/\.(png|jpg)$/, '') + '-norm.pdf';
    const doc = P.imageToPDF(stored.path, b.title || 'Berkas persyaratan');
    const ws = fs.createWriteStream(pdfPath);
    finalPath = pdfPath; mime = 'application/pdf';

    const finish = () => {
      size = fs.statSync(pdfPath).size; sha = L.shaFile(pdfPath);
      const id = insertDoc();
      res.json({ id, normalized: true });
    };
    const fail=()=>{if(!res.headersSent)res.status(500).json({error:'Konversi berkas gagal.'});};
    ws.once('error',fail);doc.once('error',fail);
    ws.once('finish',()=>{if(!res.headersSent)try{finish();}catch{fail();}});
    doc.pipe(ws);doc.end();return;
  }
  res.json({ id: insertDoc(), normalized: false });
  function insertDoc() {
    const order = b.order_id ? db.prepare('SELECT * FROM orders WHERE id=?').get(b.order_id) : null;
    const clientId = b.client_id || order?.client_id;
    const id = db.prepare(`INSERT INTO documents(client_id,order_id,item_id,category,title,doc_no,issued_at,issuer,expires_at,state,uploaded_by,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,'draft',?,?)`).run(clientId, b.order_id || null, b.item_id || null, b.category, b.title, b.doc_no || '', b.issued_at || today(), b.issuer || '', b.expires_at || null, req.user.id, now()).lastInsertRowid;
    db.prepare('INSERT INTO doc_versions(document_id,version,filename,path,mime,size,sha,reason,uploaded_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, 1, stored.filename, finalPath, mime, size, sha, 'Unggahan awal', req.user.id, now());
    if (order) L.activity(order.id, req.user.id, `Dokumen diunggah: ${b.title}`, 'doc');
    L.audit(req, 'upload', 'documents', id, { category: b.category, title: b.title, sha });
    L.notifyRoles(['owner', 'admin', 'docs'], 'Dokumen menunggu pemeriksaan', b.title, `#/admin/documents`);
    return id;
  }
}));

r.post('/documents/:id/version', L.requireRole('owner', 'admin', 'docs'), upload.single('file'), wrap((req, res) => {
  const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
  if (!d) return res.status(404).json({ error: 'Dokumen tidak ditemukan' });
  if (d.hold) return res.status(423).json({ error: 'Dokumen dalam legal hold.' });
  if (!req.body.reason) return res.status(400).json({ error: 'Alasan penggantian versi wajib diisi (K4.13)' });
  const stored = L.storeFile(req.file.path, req.file.originalname);
  const v = d.version + 1;
  db.prepare('INSERT INTO doc_versions(document_id,version,filename,path,mime,size,sha,reason,uploaded_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(d.id, v, stored.filename, stored.path, stored.mime, stored.size, stored.sha, req.body.reason, req.user.id, now());
  db.prepare("UPDATE documents SET version=?, state='review', rel_client=0, rel_partner=0 WHERE id=?").run(v, d.id);
  L.audit(req, 'version', 'documents', d.id, { version: v, reason: req.body.reason });
  res.json({ ok: true, version: v });
}));

r.post('/documents/:id/release', L.requireRole('owner', 'admin', 'docs'), wrap((req, res) => {
  const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
  const aud = req.body.audience;
  if(!d || d.archived || (req.body.version && Number(req.body.version)!==d.version))return res.status(409).json({error:'Berkas berubah. Muat ulang.'});
  if(d.category==='SYARAT_PORTAL')return res.status(403).json({error:'Persyaratan portal hanya untuk pemeriksaan internal.'});
  if(aud==='mitra' && (L.SENSITIVE_CATS.includes(d.category) || !db.prepare('SELECT 1 FROM orders WHERE id=? AND client_id=? AND partner_id IS NOT NULL').get(d.order_id,d.client_id)))return res.status(400).json({error:'Berkas ini tidak dapat dirilis ke mitra.'});
  if (!['klien', 'mitra'].includes(aud)) return res.status(400).json({ error: 'Audiens tidak valid' });
  if (d.hold) return res.status(423).json({ error: 'Dokumen dalam legal hold, rilis dibekukan.' });
  if (req.user.role === 'docs' && d.uploaded_by === req.user.id) return res.status(403).json({ error: 'Rilis memerlukan pemeriksa berbeda (maker-checker K4.6).' });
  const col = aud === 'klien' ? 'rel_client' : 'rel_partner';
  db.prepare(`UPDATE documents SET ${col}=1, state='released' WHERE id=?`).run(d.id);
  L.audit(req, 'release', 'documents', d.id, { audience: aud });
  if (aud === 'klien') {
    const u = db.prepare('SELECT id FROM users WHERE client_id=? AND role=\'klien\'').get(d.client_id);
    if (u) L.notify(u.id, 'Dokumen baru tersedia', d.title, '#/klien/documents');
  } else if (d.order_id) {
    const o = db.prepare('SELECT partner_id FROM orders WHERE id=?').get(d.order_id);
    const u = o?.partner_id && db.prepare('SELECT id FROM users WHERE partner_id=? AND role=\'mitra\'').get(o.partner_id);
    if (u) L.notify(u.id, 'Dokumen baru tersedia', d.title, '#/mitra/documents');
  }
  if (d.order_id) L.activity(d.order_id, req.user.id, `Dokumen dirilis ke ${aud}: ${d.title}`, 'doc');
  res.json({ ok: true });
}));

r.post('/documents/:id/hold', L.requireRole('owner', 'admin'), wrap((req, res) => {
  db.prepare('UPDATE documents SET hold=? WHERE id=?').run(req.body.hold ? 1 : 0, req.params.id);
  L.audit(req, 'hold', 'documents', req.params.id, req.body); res.json({ ok: true });
}));

function serveDoc(req, res, mode) {
  const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
  if (!d || d.archived) return res.status(404).json({ error: 'Dokumen tidak ditemukan' });
  if (!L.canSeeDocument(req.user, d)) { L.audit(req, 'denied', 'documents', d.id, {}); return res.status(403).json({ error: 'Anda tidak berhak mengakses dokumen ini' }); }
  if(['klien','mitra'].includes(req.user.role) && req.query.version && Number(req.query.version)!==d.version)return res.sendStatus(403);
  const v = req.query.version ? db.prepare('SELECT * FROM doc_versions WHERE document_id=? AND version=?').get(d.id, req.query.version)
    : db.prepare('SELECT * FROM doc_versions WHERE document_id=? ORDER BY version DESC LIMIT 1').get(d.id);
  if (!v || !fs.existsSync(v.path)) return res.status(404).json({ error: 'Berkas tidak tersedia' });
  db.prepare('INSERT INTO doc_access(document_id,user_id,action,ip,at) VALUES(?,?,?,?,?)').run(d.id, req.user.id, mode, req.ip, now());
  L.audit(req, mode, 'documents', d.id, { version: v.version });
  res.setHeader('Content-Type', v.mime);
  res.setHeader('Content-Disposition', `${mode === 'download' ? 'attachment' : 'inline'}; filename="${encodeURIComponent(d.title)}.pdf"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(v.path).pipe(res);
}
r.get('/documents/:id/download', wrap((req, res) => serveDoc(req, res, 'download')));
r.get('/documents/:id/preview', wrap((req, res) => serveDoc(req, res, 'preview')));
r.get('/documents/:id/versions', admin, wrap((req, res) => {
  const file=db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
  if(!L.canSeeDocument(req.user,file)) return res.status(403).json({error:'Akses dokumen ditolak'});
  res.json({ versions: db.prepare('SELECT id,version,filename,reason,size,created_at FROM doc_versions WHERE document_id=? ORDER BY version DESC').all(req.params.id),
    access: db.prepare('SELECT a.*, u.name user FROM doc_access a LEFT JOIN users u ON u.id=a.user_id WHERE document_id=? ORDER BY a.id DESC LIMIT 50').all(req.params.id) });
}));

/* ---------- invoices ---------- */
r.get('/invoices', admin, wrap((req, res) => {
  let sql = `SELECT i.*, c.name client, p.name partner, o.code order_code,
    (SELECT COALESCE(SUM(amount),0) FROM terms WHERE invoice_id=i.id) billed,
    (SELECT COALESCE(SUM(paid),0) FROM terms WHERE invoice_id=i.id) paid
    FROM invoices i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN partners p ON p.id=i.partner_id LEFT JOIN orders o ON o.id=i.order_id WHERE 1=1`;
  const args = [];
  if (req.query.status) { sql += ' AND i.status=?'; args.push(req.query.status); }
  if (req.query.q) { sql += ' AND (i.code LIKE ? OR c.name LIKE ? OR o.code LIKE ?)'; args.push(...[1, 2, 3].map(() => `%${req.query.q}%`)); }
  res.json(db.prepare(sql + ' ORDER BY i.id DESC LIMIT 300').all(...args));
}));
r.get('/invoices/:id', admin, wrap((req, res) => {
  const i = db.prepare('SELECT * FROM invoices WHERE id=?').get(req.params.id);
  res.json({ invoice: i, terms: db.prepare('SELECT * FROM terms WHERE invoice_id=? ORDER BY idx').all(i.id),
    items: db.prepare('SELECT * FROM items WHERE order_id=?').all(i.order_id),
    allocations: db.prepare('SELECT a.*, p.code payment_code, p.paid_at FROM allocations a JOIN payments p ON p.id=a.payment_id JOIN terms t ON t.id=a.term_id WHERE t.invoice_id=?').all(i.id) });
}));
r.post('/invoices', fin, wrap((req, res) => {
  const b = req.body;
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(b.order_id);
  if (!o) return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
  const audience = o.partner_id && o.model === 'reseller' ? 'mitra' : 'klien';
  if (o.partner_id && o.model === 'komisi' && audience !== 'klien') return res.status(400).json({ error: 'Model komisi: invoice ditujukan kepada klien' });
  const terms = (Array.isArray(b.terms) && b.terms.length ? b.terms : [['Pelunasan', o.total, addDays(today(), 14)]]).map(t => Array.isArray(t) ? { label: t[0], amount: t[1], due_at: t[2] } : t);
  if (terms.some(t => !t?.label || !t.due_at || !Number.isSafeInteger(Number(t.amount)) || Number(t.amount) <= 0)) return res.status(400).json({ error: 'Periksa nama, tanggal dan nominal termin' });
  const sum = terms.reduce((a, t) => a + Number(t.amount), 0);
  if (sum !== o.total) return res.status(400).json({ error: `Total termin (${L.rupiah(sum)}) harus sama dengan nilai pesanan (${L.rupiah(o.total)})` });
  const tax = L.computeTax(sum);
  const code = L.nextCode('INV');
  const id = db.prepare(`INSERT INTO invoices(code,order_id,client_id,partner_id,audience,status,issued_at,due_at,subtotal,tax_rate,tax,total,tax_mode,notes,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(code, o.id, o.client_id, audience === 'mitra' ? o.partner_id : null, audience, 'issued',
    today(), terms[terms.length - 1].due_at, tax.subtotal, tax.rate, tax.tax, tax.total, tax.mode, b.notes || '', now()).lastInsertRowid;
  terms.forEach((t, i) => db.prepare('INSERT INTO terms(invoice_id,idx,label,amount,due_at) VALUES(?,?,?,?,?)').run(id, i + 1, t.label, Number(t.amount), t.due_at));
  L.post(today(), code, [['PIUTANG', tax.total, 0], ['DITERIMA_DIMUKA', 0, tax.total]], `Invoice ${code}`);
  if (o.status === 'draft') db.prepare("UPDATE orders SET status='confirmed' WHERE id=?").run(o.id);
  L.activity(o.id, req.user.id, `Invoice ${code} diterbitkan untuk ${audience}.`, 'invoice');
  L.audit(req, 'create', 'invoices', id, { code, total: tax.total });
  res.json({ id, code });
}));
r.post('/invoices/:id/void', L.requireRole('owner', 'admin'), wrap((req, res) => {
  const i = db.prepare('SELECT * FROM invoices WHERE id=?').get(req.params.id);
  if (!req.body.reason) return res.status(400).json({ error: 'Alasan pembatalan wajib diisi' });
  const paid = db.prepare('SELECT COALESCE(SUM(paid),0) v FROM terms WHERE invoice_id=?').get(i.id).v;
  if (paid > 0) return res.status(423).json({ error: 'Invoice sudah menerima pembayaran. Pembatalan memerlukan nota kredit & kebijakan refund (T5.17) yang belum disetujui.', blocker: 'T5.17' });
  db.prepare("UPDATE invoices SET status='void', void_reason=? WHERE id=?").run(req.body.reason, i.id);
  L.post(today(), i.code, [['DITERIMA_DIMUKA', i.total, 0], ['PIUTANG', 0, i.total]], `Pembatalan ${i.code}`);
  L.audit(req, 'void', 'invoices', i.id, req.body);
  res.json({ ok: true });
}));
r.get('/invoices/:id/pdf', wrap((req, res) => {
  const i = db.prepare('SELECT * FROM invoices WHERE id=?').get(req.params.id);
  if (!i) return res.status(404).json({ error: 'Invoice tidak ditemukan' });
  const u = req.user;
  const ok = L.ADMIN_ROLES.includes(u.role) && (u.role !== 'ops') || (u.role === 'klien' && i.client_id === u.client_id && i.audience === 'klien') || (u.role === 'mitra' && i.partner_id === u.partner_id);
  if (!ok) return res.status(403).json({ error: 'Akses ditolak' });
  L.audit(req, 'pdf', 'invoices', i.id, {});
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${i.code.replace(/\//g, '-')}.pdf"`);
  const doc = P.invoicePDF(i,req.query.theme==='blue'); doc.pipe(res); doc.end();
}));

/* ---------- payments ---------- */
r.get('/payments', admin, wrap((req, res) => {
  let sql = `SELECT p.*, c.name client, pt.name partner, u.name verifier,
    (SELECT COALESCE(SUM(amount),0) FROM allocations WHERE payment_id=p.id) allocated
    FROM payments p LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN partners pt ON pt.id=p.partner_id LEFT JOIN users u ON u.id=p.verified_by WHERE 1=1`;
  const args = [];
  if (req.query.status) { sql += ' AND p.status=?'; args.push(req.query.status); }
  if (req.query.q) { sql += ' AND (p.code LIKE ? OR c.name LIKE ? OR p.note LIKE ?)'; args.push(...[1, 2, 3].map(() => `%${req.query.q}%`)); }
  res.json(db.prepare(sql + ' ORDER BY p.id DESC LIMIT 300').all(...args));
}));
r.post('/payments', L.requireRole('owner', 'admin', 'finance', 'klien', 'mitra'), upload.single('proof'), wrap((req, res) => {
  const b = req.body; const u = req.user;
  const amount = Number(b.amount);
  if (!(amount > 0)) return res.status(400).json({ error: 'Jumlah harus lebih dari nol' });
  const clientId = u.role === 'klien' ? u.client_id : (b.client_id || null);
  const partnerId = u.role === 'mitra' ? u.partner_id : (b.partner_id || null);
  if (!clientId && !partnerId) return res.status(400).json({ error: 'Pembayar wajib ditentukan' });
  let proof = null, sha = null;
  if (req.file) { const s = L.storeFile(req.file.path, req.file.originalname, 'proofs'); proof = s.path; sha = s.sha; }
  if (sha) {
    const dup = db.prepare('SELECT code FROM payments WHERE sha=?').get(sha);
    if (dup) return res.status(409).json({ error: `Bukti identik sudah pernah diunggah pada ${dup.code} (P3.12)` });
  }
  const code = L.nextCode('PAY');
  const id = db.prepare(`INSERT INTO payments(code,client_id,partner_id,amount,method,account,paid_at,proof,status,note,sha,uploaded_by,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(code, clientId, partnerId, amount, b.method || 'transfer', b.account || '', b.paid_at || today(), proof, 'pending', b.note || '', sha, u.id, now()).lastInsertRowid;
  L.audit(req, 'create', 'payments', id, { code, amount });
  L.notifyRoles(['owner', 'admin', 'finance'], 'Pembayaran menunggu verifikasi', `${code} — ${L.rupiah(amount)}`, '#/admin/payments');
  res.json({ id, code });
}));
r.post('/payments/:id/verify', fin, wrap((req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id=?').get(req.params.id);
  if (p.status === 'verified') return res.status(400).json({ error: 'Sudah terverifikasi' });
  if (p.uploaded_by === req.user.id && !['owner'].includes(req.user.role))
    return res.status(403).json({ error: 'Pemeriksa harus berbeda dari pengunggah (P3.10). Minta Owner/rekan memverifikasi.' });
  const action = req.body.action || 'verify';
  if (action === 'reject') {
    db.prepare("UPDATE payments SET status='rejected', verified_by=? WHERE id=?").run(req.user.id, p.id);
    L.audit(req, 'reject', 'payments', p.id, req.body);
    return res.json({ ok: true });
  }
  db.prepare("UPDATE payments SET status='verified', verified_by=? WHERE id=?").run(req.user.id, p.id);
  let left = p.amount;
  const scopeSql = p.partner_id ? 'i.partner_id=?' : 'i.client_id=? AND i.audience=\'klien\'';
  const terms = db.prepare(`SELECT t.* FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE ${scopeSql} AND i.status IN('issued','partial') AND t.amount>t.paid ORDER BY t.due_at,t.id`).all(p.partner_id || p.client_id);
  const touched = new Set();
  for (const t of terms) {
    if (left <= 0) break;
    const take = Math.min(left, t.amount - t.paid);
    db.prepare('INSERT INTO allocations(payment_id,term_id,amount,by_user,created_at) VALUES(?,?,?,?,?)').run(p.id, t.id, take, req.user.id, now());
    db.prepare('UPDATE terms SET paid=paid+? WHERE id=?').run(take, t.id);
    touched.add(t.invoice_id); left -= take;
  }
  for (const iid of touched) {
    const agg = db.prepare('SELECT COALESCE(SUM(amount),0) a, COALESCE(SUM(paid),0) p FROM terms WHERE invoice_id=?').get(iid);
    db.prepare('UPDATE invoices SET status=? WHERE id=?').run(agg.p >= agg.a ? 'paid' : agg.p > 0 ? 'partial' : 'issued', iid);
  }
  L.post(today(), p.code, [['KAS', p.amount, 0], ['PIUTANG', 0, p.amount]], `Penerimaan ${p.code}`);
  L.audit(req, 'verify', 'payments', p.id, { allocated: p.amount - left, credit: left });
  if (left > 0) L.notifyRoles(['owner', 'admin', 'finance'], 'Kelebihan bayar', `${p.code}: sisa ${L.rupiah(left)} belum teralokasi.`, '#/admin/payments');
  res.json({ ok: true, allocated: p.amount - left, unallocated: left });
}));
r.post('/payments/:id/allocate', fin, wrap((req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id=?').get(req.params.id);
  if (p.status !== 'verified') return res.status(400).json({ error: 'Pembayaran belum terverifikasi' });
  const used = db.prepare('SELECT COALESCE(SUM(amount),0) v FROM allocations WHERE payment_id=?').get(p.id).v;
  const amt = Number(req.body.amount);
  if (amt <= 0 || used + amt > p.amount) return res.status(400).json({ error: 'Alokasi melebihi nilai pembayaran (P3.4)' });
  const t = db.prepare('SELECT * FROM terms WHERE id=?').get(req.body.term_id);
  if (t.amount - t.paid < amt) return res.status(400).json({ error: 'Alokasi melebihi sisa tagihan termin' });
  db.prepare('INSERT INTO allocations(payment_id,term_id,amount,by_user,created_at) VALUES(?,?,?,?,?)').run(p.id, t.id, amt, req.user.id, now());
  db.prepare('UPDATE terms SET paid=paid+? WHERE id=?').run(amt, t.id);
  const agg = db.prepare('SELECT COALESCE(SUM(amount),0) a, COALESCE(SUM(paid),0) p FROM terms WHERE invoice_id=?').get(t.invoice_id);
  db.prepare('UPDATE invoices SET status=? WHERE id=?').run(agg.p >= agg.a ? 'paid' : 'partial', t.invoice_id);
  L.audit(req, 'allocate', 'payments', p.id, req.body);
  res.json({ ok: true });
}));
r.post('/payments/:id/refund', fin, L.requireApproved('T5.17', 'Kebijakan refund & biaya hangus'), wrap((req, res) => { res.json({ ok: true }); }));
r.get('/payments/:id/receipt', wrap((req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id=?').get(req.params.id);
  const u = req.user;
  const ok = L.FINANCE_ROLES.includes(u.role) || (u.role === 'klien' && p.client_id === u.client_id) || (u.role === 'mitra' && p.partner_id === u.partner_id);
  if (!ok) return res.status(403).json({ error: 'Akses ditolak' });
  if (p.status !== 'verified') return res.status(400).json({ error: 'Kuitansi hanya tersedia untuk pembayaran terverifikasi' });
  L.audit(req, 'receipt', 'payments', p.id, {});
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="kuitansi-${p.code.replace(/\//g, '-')}.pdf"`);
  const doc = P.receiptPDF(p); doc.pipe(res); doc.end();
}));

/* ---------- finance ---------- */
r.get('/expenses', fin, wrap((req, res) => {
  res.json(db.prepare(`SELECT e.*, v.name vendor, o.code order_code FROM expenses e LEFT JOIN vendors v ON v.id=e.vendor_id LEFT JOIN orders o ON o.id=e.order_id ORDER BY e.id DESC LIMIT 300`).all());
}));
r.post('/expenses', fin, wrap((req, res) => {
  const b = req.body;
  const code = L.nextCode('EXP');
  const id = db.prepare('INSERT INTO expenses(code,order_id,vendor_id,category,kind,amount,date,note,status,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(code, b.order_id || null, b.vendor_id || null, b.category, b.kind, Number(b.amount), b.date || today(), b.note || '', b.status || 'unpaid', req.user.id, now()).lastInsertRowid;
  L.post(b.date || today(), code, [[b.kind === 'hpp' ? 'HPP' : 'OPEX', Number(b.amount), 0], [b.status === 'paid' ? 'KAS' : 'UTANG', 0, Number(b.amount)]], b.category);
  L.audit(req, 'create', 'expenses', id, b);
  res.json({ id, code });
}));
r.post('/expenses/:id/pay', fin, wrap((req, res) => {
  const e = db.prepare('SELECT * FROM expenses WHERE id=?').get(req.params.id);
  if (e.status === 'paid') return res.status(400).json({ error: 'Sudah dibayar' });
  db.prepare("UPDATE expenses SET status='paid' WHERE id=?").run(e.id);
  L.post(today(), e.code, [['UTANG', e.amount, 0], ['KAS', 0, e.amount]], `Pembayaran ${e.category}`);
  L.audit(req, 'pay', 'expenses', e.id, {});
  res.json({ ok: true });
}));
r.get('/journal', fin, wrap((req, res) => {
  res.json(db.prepare('SELECT * FROM journal ORDER BY id DESC LIMIT 400').all());
}));
r.get('/periods', fin, wrap((req, res) => {
  const months = db.prepare('SELECT DISTINCT substr(date,1,7) m FROM journal ORDER BY m DESC').all().map(x => x.m);
  res.json(months.map(m => ({ month: m, ...(db.prepare('SELECT * FROM periods WHERE month=?').get(m) || { locked: 0 }) })));
}));
r.post('/periods/:month/lock', L.requireRole('owner', 'admin'), wrap((req, res) => {
  const m = req.params.month;
  const cur = db.prepare('SELECT locked FROM periods WHERE month=?').get(m);
  const to = cur && cur.locked ? 0 : 1;
  db.prepare('INSERT INTO periods(month,locked,by_user,at) VALUES(?,?,?,?) ON CONFLICT(month) DO UPDATE SET locked=excluded.locked,by_user=excluded.by_user,at=excluded.at').run(m, to, req.user.id, now());
  L.audit(req, to ? 'lock' : 'unlock', 'periods', null, { month: m });
  res.json({ ok: true, locked: to });
}));

/* ---------- reports ---------- */
function reportData(kind, from, to) {
  const f = from || '2000-01-01', t = to || today();
  switch (kind) {
    case 'sales': return { title: 'Laporan Penjualan', cols: [{ key: 'code', label: 'Pesanan', w: 110 }, { key: 'client', label: 'Klien', w: 150 }, { key: 'channel', label: 'Kanal', w: 70 }, { key: 'status', label: 'Status', w: 80 }, { key: 'total', label: 'Nilai', w: 89, align: 'right' }],
      rows: db.prepare(`SELECT o.code, c.name client, o.channel, o.status, o.total FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.ordered_at BETWEEN ? AND ? ORDER BY o.id DESC`).all(f, t).map(x => ({ ...x, total: L.rupiah(x.total) })),
      raw: db.prepare(`SELECT o.code, c.name client, o.channel, o.status, o.total FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.ordered_at BETWEEN ? AND ?`).all(f, t) };
    case 'pnl': {
      const rev = db.prepare("SELECT COALESCE(SUM(credit-debit),0) v FROM journal WHERE account='PENDAPATAN' AND date BETWEEN ? AND ?").get(f, t).v;
      const hpp = db.prepare("SELECT COALESCE(SUM(debit-credit),0) v FROM journal WHERE account='HPP' AND date BETWEEN ? AND ?").get(f, t).v;
      const opex = db.prepare("SELECT COALESCE(SUM(debit-credit),0) v FROM journal WHERE account='OPEX' AND date BETWEEN ? AND ?").get(f, t).v;
      const rows = [{ pos: 'Pendapatan (DPP)', amount: L.rupiah(rev) }, { pos: 'Beban pokok layanan (HPP)', amount: L.rupiah(-hpp) }, { pos: 'Laba kotor', amount: L.rupiah(rev - hpp) }, { pos: 'Beban operasional', amount: L.rupiah(-opex) }, { pos: 'LABA BERSIH', amount: L.rupiah(rev - hpp - opex) }];
      return { title: 'Laporan Laba Rugi (Akrual)', cols: [{ key: 'pos', label: 'Pos', w: 350 }, { key: 'amount', label: 'Jumlah', w: 149, align: 'right' }], rows, raw: rows,
        summary: [{ label: 'Pendapatan', value: L.rupiah(rev) }, { label: 'Laba kotor', value: L.rupiah(rev - hpp) }, { label: 'Laba bersih', value: L.rupiah(rev - hpp - opex) }] };
    }
    case 'cash': {
      const rows = db.prepare("SELECT date, ref, memo, SUM(debit) debit, SUM(credit) credit FROM journal WHERE account='KAS' AND date BETWEEN ? AND ? GROUP BY date, ref ORDER BY date DESC").all(f, t)
        .map(x => ({ date: x.date, ref: x.ref, memo: x.memo, masuk: L.rupiah(x.debit), keluar: L.rupiah(x.credit) }));
      return { title: 'Laporan Arus Kas', cols: [{ key: 'date', label: 'Tanggal', w: 80 }, { key: 'ref', label: 'Referensi', w: 120 }, { key: 'memo', label: 'Uraian', w: 160 }, { key: 'masuk', label: 'Masuk', w: 70, align: 'right' }, { key: 'keluar', label: 'Keluar', w: 69, align: 'right' }], rows, raw: rows,
        summary: [{ label: 'Posisi kas', value: L.rupiah(L.balance('KAS').net) }] };
    }
    case 'ar': {
      const rows = db.prepare(`SELECT i.code, c.name payer, t.label, t.due_at, t.amount, t.paid FROM terms t JOIN invoices i ON i.id=t.invoice_id JOIN clients c ON c.id=i.client_id
        WHERE i.status IN('issued','partial') AND t.amount>t.paid ORDER BY t.due_at`).all()
        .map(x => ({ code: x.code, payer: x.payer, label: x.label, due: x.due_at, sisa: L.rupiah(x.amount - x.paid), umur: Math.max(0, Math.floor((Date.now() - new Date(x.due_at)) / 864e5)) + ' hari' }));
      return { title: 'Laporan Piutang', cols: [{ key: 'code', label: 'Invoice', w: 105 }, { key: 'payer', label: 'Penagih', w: 140 }, { key: 'label', label: 'Termin', w: 90 }, { key: 'due', label: 'Jatuh Tempo', w: 80 }, { key: 'sisa', label: 'Sisa', w: 84, align: 'right' }], rows, raw: rows,
        summary: [{ label: 'Total piutang', value: L.rupiah(L.balance('PIUTANG').net) }] };
    }
    case 'ap': {
      const rows = db.prepare("SELECT e.code, COALESCE(v.name,'-') vendor, e.category, e.amount, e.date FROM expenses e LEFT JOIN vendors v ON v.id=e.vendor_id WHERE e.status='unpaid' ORDER BY e.date")
        .all().map(x => ({ code: x.code, vendor: x.vendor, category: x.category, date: x.date, amount: L.rupiah(x.amount) }));
      return { title: 'Laporan Utang', cols: [{ key: 'code', label: 'Kode', w: 105 }, { key: 'vendor', label: 'Vendor', w: 170 }, { key: 'category', label: 'Kategori', w: 130 }, { key: 'amount', label: 'Jumlah', w: 94, align: 'right' }], rows, raw: rows,
        summary: [{ label: 'Total utang', value: L.rupiah(L.balance('UTANG').credit - L.balance('UTANG').debit) }] };
    }
    case 'profit-order': {
      const rows = db.prepare(`SELECT o.code, c.name client, o.total, COALESCE((SELECT SUM(amount) FROM expenses WHERE order_id=o.id AND kind='hpp'),0) hpp
        FROM orders o JOIN clients c ON c.id=o.client_id WHERE o.status!='cancelled' ORDER BY o.id DESC`).all()
        .map(x => ({ code: x.code, client: x.client, omzet: L.rupiah(x.total), hpp: L.rupiah(x.hpp), margin: L.rupiah(x.total - x.hpp), pct: x.total ? Math.round(((x.total - x.hpp) / x.total) * 100) + '%' : '0%' }));
      return { title: 'Keuntungan per Pesanan', cols: [{ key: 'code', label: 'Pesanan', w: 100 }, { key: 'client', label: 'Klien', w: 130 }, { key: 'omzet', label: 'Omzet', w: 90, align: 'right' }, { key: 'hpp', label: 'HPP', w: 90, align: 'right' }, { key: 'margin', label: 'Margin', w: 89, align: 'right' }], rows, raw: rows };
    }
    case 'profit-service': {
      const rows = db.prepare(`SELECT i.name, COUNT(*) n, SUM(i.price) omzet, SUM(i.cost) est FROM items i JOIN orders o ON o.id=i.order_id WHERE o.status!='cancelled' GROUP BY i.name ORDER BY omzet DESC`).all()
        .map(x => ({ name: x.name, n: x.n, omzet: L.rupiah(x.omzet), margin: L.rupiah(x.omzet - x.est) }));
      return { title: 'Keuntungan per Layanan', cols: [{ key: 'name', label: 'Layanan', w: 230 }, { key: 'n', label: 'Jumlah', w: 60 }, { key: 'omzet', label: 'Omzet', w: 105, align: 'right' }, { key: 'margin', label: 'Margin estimasi', w: 104, align: 'right' }], rows, raw: rows };
    }
    case 'partners': {
      const rows = db.prepare(`SELECT p.code, p.name, p.model, COUNT(o.id) orders, COALESCE(SUM(o.total),0) value,
        COALESCE((SELECT SUM(t.amount-t.paid) FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE i.partner_id=p.id AND i.status IN('issued','partial')),0) outstanding
        FROM partners p LEFT JOIN orders o ON o.partner_id=p.id GROUP BY p.id ORDER BY value DESC`).all()
        .map(x => ({ code: x.code, name: x.name, model: x.model, orders: x.orders, value: L.rupiah(x.value), outstanding: L.rupiah(x.outstanding) }));
      return { title: 'Performa Mitra', cols: [{ key: 'code', label: 'Kode', w: 80 }, { key: 'name', label: 'Mitra', w: 160 }, { key: 'model', label: 'Model', w: 70 }, { key: 'orders', label: 'Pesanan', w: 60 }, { key: 'value', label: 'Nilai', w: 129, align: 'right' }], rows, raw: rows };
    }
    default: return { title: 'Laporan', cols: [], rows: [], raw: [] };
  }
}
r.get('/reports/:kind', fin, wrap((req, res) => res.json(reportData(req.params.kind, req.query.from, req.query.to))));
r.get('/reports/:kind/export', fin, wrap((req, res) => {
  const d = reportData(req.params.kind, req.query.from, req.query.to);
  L.audit(req, 'export', 'reports', null, { kind: req.params.kind, format: req.query.format });
  if (req.query.format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.kind}.pdf"`);
    const doc = P.reportPDF(d.title, `Periode ${req.query.from || 'awal'} s.d. ${req.query.to || today()}`, d.cols, d.rows, d.summary);
    doc.pipe(res); doc.end();
  } else {
    const keys = d.raw.length ? Object.keys(d.raw[0]) : [];
    const csv = [keys.join(';'), ...d.raw.map(row => keys.map(k => `"${String(row[k] ?? '').replace(/"/g, '""')}"`).join(';'))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.kind}.csv"`);
    res.send('\uFEFF' + csv);
  }
}));

/* ---------- misc admin ---------- */
r.get('/users', L.requireRole('owner', 'admin'), wrap((req, res) => {
  res.json(db.prepare('SELECT id,name,email,role,client_id,partner_id,active,created_at FROM users ORDER BY id').all());
}));
r.post('/users', L.requireRole('owner', 'admin'), wrap((req, res) => {
  const bcrypt = require('bcryptjs'); const b = req.body;
  if(req.user.role!=='owner'&&['owner','admin'].includes(b.role))return res.status(403).json({error:'Hanya pemilik dapat membuat akun pengelola.'});
  if (!b.password || b.password.length < 8) return res.status(400).json({ error: 'Kata sandi minimal 8 karakter' });
  const id = db.prepare('INSERT INTO users(name,email,phone,pass,role,client_id,partner_id,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(b.name, String(b.email).trim().toLowerCase(), b.phone || '', bcrypt.hashSync(b.password, 10), b.role, b.client_id || null, b.partner_id || null, now()).lastInsertRowid;
  L.audit(req, 'create', 'users', id, { role: b.role }); res.json({ id });
}));
r.put('/users/:id', L.requireRole('owner', 'admin'), wrap((req, res) => {
  const b = req.body;
  const target=db.prepare('SELECT role FROM users WHERE id=?').get(req.params.id);
  if(!target)return res.sendStatus(404);
  if(req.user.role!=='owner'&&[target.role,b.role].some(x=>['owner','admin'].includes(x)))return res.status(403).json({error:'Hanya pemilik dapat mengubah akun pengelola.'});
  if (b.password || b.role || b.active!==undefined) {
    db.prepare('DELETE FROM v15_codes WHERE uid=?').run(req.params.id);
    db.prepare('DELETE FROM recovery9 WHERE uid=?').run(req.params.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
  }
  if (b.password) { const bcrypt = require('bcryptjs'); db.prepare('UPDATE users SET pass=? WHERE id=?').run(bcrypt.hashSync(b.password, 10), req.params.id); }
  if (b.active !== undefined) db.prepare('UPDATE users SET active=? WHERE id=?').run(b.active ? 1 : 0, req.params.id);
  if (b.role) db.prepare('UPDATE users SET role=? WHERE id=?').run(b.role, req.params.id);
  L.audit(req, 'update', 'users', req.params.id, { role: b.role, active: b.active }); res.json({ ok: true });
}));
r.get('/audit', L.requireRole('owner', 'admin'), wrap((req, res) => {
  res.json(db.prepare('SELECT a.*, u.name user FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 300').all());
}));
r.get('/tickets', admin, wrap((req, res) => {
  res.json(db.prepare('SELECT t.*, c.name client, p.name partner, o.code order_code FROM tickets t LEFT JOIN clients c ON c.id=t.client_id LEFT JOIN partners p ON p.id=t.partner_id LEFT JOIN orders o ON o.id=t.order_id ORDER BY t.id DESC').all());
}));
r.post('/tickets/:id/reply', admin, wrap((req, res) => {
  db.prepare("UPDATE tickets SET reply=?, status='answered' WHERE id=?").run(req.body.reply, req.params.id);
  const t = db.prepare('SELECT * FROM tickets WHERE id=?').get(req.params.id);
  const u = t.client_id ? db.prepare('SELECT id FROM users WHERE client_id=? AND role=\'klien\'').get(t.client_id) : db.prepare('SELECT id FROM users WHERE partner_id=? AND role=\'mitra\'').get(t.partner_id);
  if (u) L.notify(u.id, 'Balasan bantuan', t.subject, '#/klien/help');
  L.audit(req, 'reply', 'tickets', t.id, {}); res.json({ ok: true });
}));
r.get('/settings', L.requireRole('owner', 'admin'), wrap((req, res) => {
  const all = {}; for (const row of db.prepare('SELECT * FROM settings').all()) all[row.k] = row.v;
  res.json({ settings: all, blockers: blockers(), tax: L.taxConfig(), periods: db.prepare('SELECT * FROM periods').all() });
}));
r.post('/settings', L.requireRole('owner'), wrap((req, res) => {
  for (const [k, v] of Object.entries(req.body.settings || {})) if(k!=='blockers')setSetting(k, v);
  L.audit(req, 'settings', 'settings', null, req.body.settings); res.json({ ok: true });
}));
r.post('/blockers/:id/approve', L.requireRole('owner'), wrap((req, res) => {
  const b = blockers(); const id = req.params.id;
  if (!b[id]) return res.status(404).json({ error: 'Blocker tidak dikenal' });
  if (!req.body.decision) return res.status(400).json({ error: 'Catatan keputusan wajib diisi' });
  b[id].approved = true; b[id].decision = req.body.decision; b[id].approved_at = now(); b[id].approved_by = req.user.id;
  setSetting('blockers', JSON.stringify(b));
  if (id === 'T5.19' && req.body.tax_mode) setSetting('tax_mode', req.body.tax_mode);
  L.audit(req, 'approve', 'blockers', null, { id, decision: req.body.decision });
  res.json({ ok: true, blockers: b });
}));
r.get('/partner-prices/:id', admin, wrap((req, res) => {
  res.json(db.prepare('SELECT s.id service_id, s.name, s.price public_price,s.partner_default, pp.price,(SELECT v.price FROM v15_prices v JOIN partners p ON p.tier=v.tier COLLATE NOCASE WHERE p.id=? AND v.service=s.id) tier_price FROM services s LEFT JOIN partner_prices pp ON pp.service_id=s.id AND pp.partner_id=? WHERE s.active=1 AND s.archived=0 AND s.price IS NOT NULL').all(req.params.id,req.params.id));
}));
r.post('/partner-prices/:id', L.requireRole('owner', 'admin'), wrap((req, res) => {
  if((req.body.prices||[]).some(x=>x.price!=null&&(!Number.isSafeInteger(x.price)||x.price<=0)))return res.status(400).json({error:'Harga khusus harus positif.'});
  for (const row of req.body.prices || []) if(row.price==null) db.prepare('DELETE FROM partner_prices WHERE partner_id=? AND service_id=?').run(req.params.id,row.service_id); else db.prepare('INSERT OR REPLACE INTO partner_prices(partner_id,service_id,price) VALUES(?,?,?)').run(req.params.id, row.service_id, Number(row.price));
  L.audit(req, 'prices', 'partners', req.params.id, req.body); res.json({ ok: true });
}));
r.post('/import', L.requireRole('owner'), L.requireApproved('MIGRASI', 'Migrasi data awal'), wrap((req, res) => res.json({ ok: true })));

module.exports = r;