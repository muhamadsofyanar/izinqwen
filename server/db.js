'use strict';
const fs = require('fs');
const path = require('path');
const openDb = require('./sqlite');
const bcrypt = require('bcryptjs');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(ROOT, 'storage');
for (const d of [DATA_DIR, STORAGE_DIR, path.join(STORAGE_DIR, 'docs'), path.join(STORAGE_DIR, 'proofs'), path.join(STORAGE_DIR, 'tmp')]) {
  fs.mkdirSync(d, { recursive: true });
}

const db = openDb(path.join(DATA_DIR, 'izinhukum.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,phone TEXT,pass TEXT,role TEXT,client_id INT,partner_id INT,active INT DEFAULT 1,created_at TEXT);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY,user_id INT,expires INT,created_at TEXT);
CREATE TABLE IF NOT EXISTS clients(id INTEGER PRIMARY KEY,code TEXT,name TEXT,phone TEXT,email TEXT,address TEXT,status TEXT DEFAULT 'active',source TEXT,partner_id INT,notes TEXT,created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS entities(id INTEGER PRIMARY KEY,client_id INT,kind TEXT,name TEXT,status TEXT,npwp TEXT,nib TEXT,data TEXT,created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS partners(id INTEGER PRIMARY KEY,code TEXT,name TEXT,pic TEXT,phone TEXT,email TEXT,tier TEXT,model TEXT DEFAULT 'reseller',credit_limit INT DEFAULT 0,status TEXT DEFAULT 'active',created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS partner_prices(partner_id INT,service_id INT,price INT,PRIMARY KEY(partner_id,service_id));
CREATE TABLE IF NOT EXISTS vendors(id INTEGER PRIMARY KEY,name TEXT,kind TEXT,phone TEXT,notes TEXT,status TEXT DEFAULT 'active',archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY,code TEXT,name TEXT,category TEXT,price INT,cost INT,duration_days INT,description TEXT,requirements TEXT,workflow TEXT,active INT DEFAULT 1);
CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY,name TEXT,phone TEXT,email TEXT,source TEXT,service_id INT,offer INT,status TEXT,notes TEXT,partner_id INT,client_id INT,created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,code TEXT,client_id INT,entity_id INT,partner_id INT,model TEXT,channel TEXT,status TEXT,hold_reason TEXT,pic_id INT,ordered_at TEXT,due_at TEXT,data_complete_at TEXT,completed_at TEXT,total INT DEFAULT 0,notes TEXT,created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY,order_id INT,service_id INT,name TEXT,price INT,cost INT,status TEXT,vendor_id INT,checks TEXT,due_at TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS stages(id INTEGER PRIMARY KEY,item_id INT,idx INT,name TEXT,kind TEXT,grp INT,status TEXT,note TEXT,client_note TEXT,assignee_id INT,started_at TEXT,done_at TEXT,waiting_since TEXT);
CREATE TABLE IF NOT EXISTS documents(id INTEGER PRIMARY KEY,client_id INT,order_id INT,item_id INT,category TEXT,title TEXT,doc_no TEXT,issued_at TEXT,issuer TEXT,expires_at TEXT,state TEXT DEFAULT 'draft',rel_client INT DEFAULT 0,rel_partner INT DEFAULT 0,version INT DEFAULT 1,hold INT DEFAULT 0,uploaded_by INT,created_at TEXT,archived INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS doc_versions(id INTEGER PRIMARY KEY,document_id INT,version INT,filename TEXT,path TEXT,mime TEXT,size INT,sha TEXT,reason TEXT,uploaded_by INT,created_at TEXT);
CREATE TABLE IF NOT EXISTS doc_access(id INTEGER PRIMARY KEY,document_id INT,user_id INT,action TEXT,ip TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY,code TEXT,order_id INT,client_id INT,partner_id INT,audience TEXT,status TEXT,issued_at TEXT,due_at TEXT,subtotal INT,tax_rate REAL DEFAULT 0,tax INT DEFAULT 0,total INT,tax_mode TEXT,notes TEXT,void_reason TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS terms(id INTEGER PRIMARY KEY,invoice_id INT,idx INT,label TEXT,amount INT,due_at TEXT,paid INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY,code TEXT,client_id INT,partner_id INT,amount INT,method TEXT,account TEXT,paid_at TEXT,proof TEXT,status TEXT,note TEXT,sha TEXT,uploaded_by INT,verified_by INT,created_at TEXT);
CREATE TABLE IF NOT EXISTS allocations(id INTEGER PRIMARY KEY,payment_id INT,term_id INT,amount INT,by_user INT,created_at TEXT);
CREATE TABLE IF NOT EXISTS expenses(id INTEGER PRIMARY KEY,code TEXT,order_id INT,vendor_id INT,category TEXT,kind TEXT,amount INT,date TEXT,note TEXT,status TEXT,created_by INT,created_at TEXT);
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY,date TEXT,ref TEXT,account TEXT,debit INT DEFAULT 0,credit INT DEFAULT 0,memo TEXT);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at TEXT,user_id INT,action TEXT,entity TEXT,entity_id INT,detail TEXT,ip TEXT);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS counters(k TEXT PRIMARY KEY,n INT);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,user_id INT,title TEXT,body TEXT,link TEXT,read INT DEFAULT 0,at TEXT);
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,client_id INT,partner_id INT,order_id INT,subject TEXT,body TEXT,status TEXT,reply TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS periods(month TEXT PRIMARY KEY,locked INT DEFAULT 0,by_user INT,at TEXT);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,order_id INT,at TEXT,user_id INT,text TEXT,kind TEXT);
CREATE INDEX IF NOT EXISTS ix_orders_client ON orders(client_id);
CREATE INDEX IF NOT EXISTS ix_items_order ON items(order_id);
CREATE INDEX IF NOT EXISTS ix_stages_item ON stages(item_id);
CREATE INDEX IF NOT EXISTS ix_docs_client ON documents(client_id);
CREATE INDEX IF NOT EXISTS ix_alloc_term ON allocations(term_id);
CREATE INDEX IF NOT EXISTS ix_journal_date ON journal(date);
CREATE INDEX IF NOT EXISTS ix_audit_at ON audit(at);
`);

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(new Date(d).getTime() + n * 864e5).toISOString().slice(0, 10);

const DEFAULT_SETTINGS = {
  tax_mode: 'NON_PKP',
  tax_rate: '0.11',
  brand_name: process.env.BRAND_NAME || 'PT PRAKTISI IZIN HUKUM',
  brand_phone: process.env.BRAND_PHONE || '',
  brand_email: process.env.BRAND_EMAIL || '',
  brand_address: process.env.BRAND_ADDRESS || '',
  dp_percent: '50',
  attribution_months: '12',
  blockers: JSON.stringify({
    'T5.19': { title: 'Kebijakan PPN (inklusif/eksklusif)', approved: false, safe: 'NON_PKP — tanpa PPN, tanpa faktur pajak' },
    'T5.20': { title: 'Pajak atas komisi mitra', approved: false, safe: 'Perhitungan & pembayaran komisi dinonaktifkan' },
    'T5.17': { title: 'Rumus biaya hangus pembatalan', approved: false, safe: 'Refund & pembatalan berbiaya dinonaktifkan' },
    'T5.18': { title: 'Penanggung biaya rework', approved: false, safe: 'Biaya rework dicatat manual, tanpa alokasi otomatis' },
    'D1.6': { title: 'Masa berlaku atribusi & sengketa mitra', approved: false, safe: 'Atribusi terkunci permanen sampai Owner mengubah' },
    'MIGRASI': { title: 'Penanggung jawab & metode migrasi data', approved: false, safe: 'Impor massal dinonaktifkan' }
  })
};

if (!db.prepare("PRAGMA table_info(services)").all().some(c => c.name === "archived")) db.exec("ALTER TABLE services ADD COLUMN archived INTEGER NOT NULL DEFAULT 0");
function getSetting(k, fallback = null) {
  const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k);
  return r ? r.v : fallback;
}
function setSetting(k, v) {
  db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, String(v));
}
function blockers() { try { return JSON.parse(getSetting('blockers', '{}')); } catch { return {}; } }
function isApproved(id) { const b = blockers()[id]; return !!(b && b.approved); }

const WF = {
  pt: [
    { name: 'Penerimaan pesanan', kind: 'internal', grp: 1 },
    { name: 'Pengumpulan data pendiri', kind: 'client', grp: 2 },
    { name: 'Pemeriksaan data', kind: 'internal', grp: 3 },
    { name: 'Pemesanan nama PT', kind: 'third', grp: 4 },
    { name: 'Akta ditandatangani di hadapan notaris', kind: 'third', grp: 5 },
    { name: 'Penerimaan SK Pengesahan Badan Hukum', kind: 'third', grp: 6 },
    { name: 'Pengurusan NPWP', kind: 'third', grp: 7 },
    { name: 'Pengurusan NIB (OSS)', kind: 'third', grp: 7 },
    { name: 'Pemeriksaan dokumen (QA)', kind: 'qa', grp: 8 },
    { name: 'Pengiriman dokumen digital', kind: 'internal', grp: 9 },
    { name: 'Pengiriman dokumen fisik', kind: 'internal', grp: 10 },
    { name: 'Penyelesaian pesanan', kind: 'internal', grp: 11 }
  ],
  cv: [
    { name: 'Penerimaan pesanan', kind: 'internal', grp: 1 },
    { name: 'Pengumpulan data sekutu', kind: 'client', grp: 2 },
    { name: 'Pemeriksaan data', kind: 'internal', grp: 3 },
    { name: 'Pemesanan nama CV', kind: 'third', grp: 4 },
    { name: 'Akta ditandatangani di hadapan notaris', kind: 'third', grp: 5 },
    { name: 'Pendaftaran CV (SABU)', kind: 'third', grp: 6 },
    { name: 'Pengurusan NPWP', kind: 'third', grp: 7 },
    { name: 'Pengurusan NIB (OSS)', kind: 'third', grp: 7 },
    { name: 'Pemeriksaan dokumen (QA)', kind: 'qa', grp: 8 },
    { name: 'Pengiriman dokumen', kind: 'internal', grp: 9 },
    { name: 'Penyelesaian pesanan', kind: 'internal', grp: 10 }
  ],
  yayasan: [
    { name: 'Penerimaan pesanan', kind: 'internal', grp: 1 },
    { name: 'Pengumpulan data organ yayasan', kind: 'client', grp: 2 },
    { name: 'Pemeriksaan data', kind: 'internal', grp: 3 },
    { name: 'Pemesanan nama yayasan', kind: 'third', grp: 4 },
    { name: 'Akta ditandatangani di hadapan notaris', kind: 'third', grp: 5 },
    { name: 'Penerimaan SK Pengesahan Badan Hukum', kind: 'third', grp: 6 },
    { name: 'Pengurusan NPWP', kind: 'third', grp: 7 },
    { name: 'Pengurusan NIB (OSS)', kind: 'third', grp: 7 },
    { name: 'Pemeriksaan dokumen (QA)', kind: 'qa', grp: 8 },
    { name: 'Pengiriman dokumen digital', kind: 'internal', grp: 9 },
    { name: 'Pengiriman dokumen fisik', kind: 'internal', grp: 10 },
    { name: 'Penyelesaian pesanan', kind: 'internal', grp: 11 }
  ],
  ringkas: [
    { name: 'Penerimaan data', kind: 'client', grp: 1 },
    { name: 'Pemeriksaan data', kind: 'internal', grp: 2 },
    { name: 'Pengajuan pada sistem berwenang', kind: 'third', grp: 3 },
    { name: 'Pemeriksaan hasil (QA)', kind: 'qa', grp: 4 },
    { name: 'Penyerahan dokumen', kind: 'internal', grp: 5 }
  ]
};
const REQ = {
  badan: [
    { key: 'ktp', label: 'KTP seluruh pendiri/pengurus', kind: 'doc', required: true },
    { key: 'kk', label: 'Kartu Keluarga penanggung jawab', kind: 'doc', required: true },
    { key: 'nama', label: 'Usulan nama badan hukum (3 kata)', kind: 'field', required: true },
    { key: 'modal', label: 'Struktur modal & kepemilikan', kind: 'field', required: true },
    { key: 'alamat', label: 'Alamat domisili usaha', kind: 'field', required: true },
    { key: 'kbli', label: 'Bidang usaha / KBLI 2020', kind: 'field', required: true }
  ],
  pajak: [
    { key: 'ktp', label: 'KTP penanggung jawab', kind: 'doc', required: true },
    { key: 'akta', label: 'Akta & SK badan hukum', kind: 'doc', required: true },
    { key: 'email', label: 'Email aktif untuk verifikasi', kind: 'field', required: true }
  ]
};


function initialize(){
 db.exec(`CREATE TABLE IF NOT EXISTS registrations(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,phone TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('klien','mitra')),pass TEXT NOT NULL,created_at TEXT NOT NULL);`);
 db.transaction(()=>{
  if(!db.prepare('PRAGMA table_info(services)').all().some(c=>c.name==='rate_note'))
   db.exec("ALTER TABLE services ADD COLUMN rate_note TEXT DEFAULT ''; ALTER TABLE services ADD COLUMN partner_default INTEGER; ALTER TABLE services ADD COLUMN minimum INTEGER; ALTER TABLE services ADD COLUMN sequence INTEGER DEFAULT 999;");
  if(db.prepare('SELECT 1 FROM users LIMIT 1').get())return;
  const email=(process.env.OWNER_EMAIL||'').trim().toLowerCase(),pass=process.env.OWNER_PASSWORD||'';
  if(!/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(email)||pass.trim().length<16||Buffer.byteLength(pass)>72)throw Error('Isi OWNER_EMAIL dan OWNER_PASSWORD unik (minimal 16 karakter, maksimal 72 byte).');
  if(!/^62[0-9]{8,13}$/.test(DEFAULT_SETTINGS.brand_phone))throw Error('Isi BRAND_PHONE dengan nomor WhatsApp berawalan 62 tanpa spasi.');
  for(const [k,v] of Object.entries(DEFAULT_SETTINGS))setSetting(k,v);
  db.prepare("INSERT INTO users(name,email,phone,pass,role,created_at) VALUES(?,?,?,?,'owner',?)").run(process.env.OWNER_NAME||'Pemilik',email,DEFAULT_SETTINGS.brand_phone,bcrypt.hashSync(pass,12),now());
 })();
}
module.exports={db,initialize,now,today,addDays,getSetting,setSetting,blockers,isApproved,DATA_DIR,STORAGE_DIR,WF,REQ};
