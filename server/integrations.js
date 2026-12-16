'use strict';
const crypto=require('node:crypto'), fs=require('node:fs'), path=require('node:path');
const {db,DATA_DIR,now,today,getSetting}=require('./db');
const L=require('./lib');
db.exec(`
CREATE TABLE IF NOT EXISTS channels(name TEXT PRIMARY KEY,payload TEXT);
CREATE TABLE IF NOT EXISTS deliveries(id INTEGER PRIMARY KEY,channel TEXT,uid INT,state TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS checkout(ref TEXT PRIMARY KEY,tid INT,amount INT,mode TEXT,uid INT,remote TEXT UNIQUE,state TEXT,at TEXT);
CREATE TABLE IF NOT EXISTS doit_events(id TEXT PRIMARY KEY,ref TEXT,at TEXT);`);
const keyfile=path.join(DATA_DIR,'integrations.key');
function key(create=false){
  if(create && !fs.existsSync(keyfile) && !db.prepare('SELECT 1 FROM channels').get())
    fs.writeFileSync(keyfile,crypto.randomBytes(32),{flag:'wx',mode:0o600});
  return fs.readFileSync(keyfile);
}
const names=['mailketing','starsender','doit'];
function config(name){
  const row=db.prepare('SELECT payload FROM channels WHERE name=?').get(name);
  if(!row) return {enabled:false,mode:'test'};
  const buf=Buffer.from(row.payload,'base64');
  const c=crypto.createDecipheriv('aes-256-gcm',key(),buf.subarray(0,12));
  c.setAAD(Buffer.from(name)); c.setAuthTag(buf.subarray(12,28));
  return JSON.parse(Buffer.concat([c.update(buf.subarray(28)),c.final()]).toString());
}
function save(name,obj){
  const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(true),iv);
  c.setAAD(Buffer.from(name));
  const data=Buffer.concat([c.update(JSON.stringify(obj)),c.final()]);
  db.prepare('INSERT OR REPLACE INTO channels VALUES(?,?)').run(name,Buffer.concat([iv,c.getAuthTag(),data]).toString('base64'));
}
function mode(){
  try{const c=config('doit');return c.enabled?c.mode:null;}catch{return null;}
}
async function request(url,headers,body){
  const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...headers},
    body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!r.ok) throw Error('Provider');
  return r.json();
}
async function send(name,c,target,title,uid,custom){
  const id=db.prepare("INSERT INTO deliveries(channel,uid,state,at) VALUES(?,?,'proses',?)").run(name,uid,now()).lastInsertRowid;
  let state='gagal';
  try{
    const msg=custom||title+'. Silakan masuk ke portal PIH untuk melihat detail.';
    let r;
    if(name==='mailketing'){
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw Error();
      r=await request('https://api.mailketing.co.id/api/v2/send',{'X-Api-Token':c.token},
        {from_name:c.sender,from_email:c.email,recipient:target,subject:'PIH • '+title,content:msg.replaceAll('&','&amp;').replaceAll('<','&lt;')});
    }else{
      const to=String(target||'').replace(/[ +()-]/g,'').replace(/^0/,'62');
      if(!/^62\d{8,13}$/.test(to)) throw Error();
      r=await request('https://api.starsender.online/api/send',{Authorization:c.token},{messageType:'text',to,body:msg});
    }
    if(r.success!==true) throw Error();
    state='diterima API';
  }finally{db.prepare('UPDATE deliveries SET state=? WHERE id=?').run(state,id);}
}
function dispatch(uid,title){
  const u=db.prepare('SELECT email,phone FROM users WHERE id=? AND active=1').get(uid);
  if(!u)return;
  for(const name of names.slice(0,2)){
    const c=config(name);
    if(c.enabled)send(name,c,name==='mailketing'?u.email:u.phone,title,uid).catch(()=>{});
  }
}
const root='https://pay.doit.id/v1/payments';
const auth=c=>({Authorization:'Bearer '+c.token});
const term=id=>db.prepare(`SELECT t.*,i.code,i.status,i.client_id,i.partner_id,i.audience FROM terms t JOIN invoices i ON i.id=t.invoice_id WHERE t.id=?`).get(id);
function owns(u,t){
  return t && t.audience===u.role && (u.role==='klien'?u.client_id && u.client_id===t.client_id:u.partner_id && u.partner_id===t.partner_id);
}
async function checkout(req,res){
  if(!req.is('application/json'))return res.sendStatus(415);
  const c=config('doit'), t=term(req.params.id);
  if(!c.enabled || !owns(req.user,t))return res.status(403).json({error:'Tagihan tidak tersedia.'});
  const amount=t.amount-t.paid;
  if(!['issued','partial'].includes(t.status)||amount<=0)return res.status(409).json({error:'Termin tidak aktif.'});
  let row=db.prepare("SELECT * FROM checkout WHERE tid=? AND mode=? AND state IN ('pending','creating','review')").get(t.id,c.mode);
  if(row && (row.amount!==amount || row.state==='review'))return res.status(409).json({error:'Hubungi keuangan untuk memeriksa pembayaran sebelumnya.'});
  const ref=row?.ref || 'PIH-'+crypto.randomUUID();
  if(!row)db.prepare("INSERT INTO checkout VALUES(?,?,?,?,?,NULL,'creating',?)").run(ref,t.id,amount,c.mode,req.user.id,now());
  const p=row?.remote ? await request(root+'/'+encodeURIComponent(row.remote),auth(c)) :
    await request(root,{...auth(c),'Idempotency-Key':ref},{reference:ref,amount,rail:'any'});
  if(!p.id || p.reference!==ref || amount!==p.amount || (row?.remote && p.id!==row.remote)) throw Error();
  db.prepare("UPDATE checkout SET remote=?,state='pending' WHERE ref=? AND state='creating'").run(p.id,ref);
  if(['expired','cancelled','canceled','failed'].includes(p.status)){
    db.prepare("UPDATE checkout SET state='expired' WHERE ref=? AND state='pending'").run(ref);
    return res.status(409).json({error:'Tautan berakhir. Klik kembali untuk membuat tautan baru.'});
  }
  if(p.status!=='pending')return res.status(409).json({error:'Pembayaran sedang dikonfirmasi. Muat ulang tagihan.'});
  const latest=term(t.id);
  if(!latest || latest.amount-latest.paid!==amount || !owns(req.user,latest) || mode()!==c.mode || !['issued','partial'].includes(latest.status))
    return res.status(409).json({error:'Status tagihan berubah. Muat ulang halaman.'});
  if(new URL(p.hosted_url).origin!=='https://pay.doit.id')throw Error();
  res.json({url:p.hosted_url});
}
function settle(row,p,event){
  db.transaction(()=>{
    if(!db.prepare('INSERT OR IGNORE INTO doit_events VALUES(?,?,?)').run(event,row.ref,now()).changes)return;
    if(!db.prepare("UPDATE checkout SET state='paid',remote=? WHERE ref=? AND state NOT IN ('paid','review')").run(p.id,row.ref).changes)return;
    if(row.mode==='test')return;
    const t=term(row.tid),u=db.prepare('SELECT * FROM users WHERE id=?').get(row.uid);
    if(!u || !owns(u,t) || !['issued','partial'].includes(t.status) || t.amount-t.paid!==row.amount){
      db.prepare("UPDATE checkout SET state='review' WHERE ref=?").run(row.ref);
      L.notifyRoles(L.FINANCE_ROLES,'Rekonsiliasi Doit diperlukan',row.ref+' • Rp'+row.amount,'#/admin/settings');
      return;
    }
    const code=L.nextCode('PAY'),day=today();
    const pid=db.prepare(`INSERT INTO payments(code,client_id,partner_id,amount,method,account,paid_at,status,note,uploaded_by,created_at)
      VALUES(?,?,?,?,'doit','Doit.id',?,'verified',?,?,?)`).run(code,t.audience==='klien'?t.client_id:null,t.audience==='mitra'?t.partner_id:null,row.amount,day,p.id,row.uid,now()).lastInsertRowid;
    db.prepare('INSERT INTO allocations(payment_id,term_id,amount,by_user,created_at) VALUES(?,?,?,NULL,?)').run(pid,t.id,row.amount,now());
    db.prepare('UPDATE terms SET paid=amount WHERE id=?').run(t.id);
    db.prepare("UPDATE invoices SET status=CASE WHEN EXISTS(SELECT 1 FROM terms WHERE invoice_id=? AND paid<amount) THEN 'partial' ELSE 'paid' END WHERE id=?").run(t.invoice_id,t.invoice_id);
    L.post(day,code,[['KAS',row.amount,0],['PIUTANG',0,row.amount]],'Penerimaan Doit '+p.id);
    L.audit(null,'doit_paid','payments',pid,{ref:row.ref,term:t.id});
    L.notify(row.uid,'Pembayaran diterima',t.code,'#/'+t.audience+'/billing');
    L.notifyRoles(L.FINANCE_ROLES,'Pembayaran Doit diterima',t.code,'#/admin/payments');
  })();
}
async function hook(req,res){
  const c=config('doit');
  const pairs=(req.get('PayBridge-Signature')||'').split(',').map(x=>x.trim().split('='));
  const {t,v1}=Object.fromEntries(pairs);
  if(!c.secret || !/^\d+$/.test(t)||! /^[a-f0-9]{64}$/i.test(v1)||!Buffer.isBuffer(req.body))return res.sendStatus(403);
  const mac=crypto.createHmac('sha256',c.secret).update(t+'.').update(req.body).digest();
  if(!crypto.timingSafeEqual(mac,Buffer.from(v1,'hex')))return res.sendStatus(403);
  const event=JSON.parse(req.body.toString()),p=event.data;
  if(event.type!=='payment.paid'||!event.id||p?.status!=='paid')return res.sendStatus(200);
  const row=db.prepare('SELECT * FROM checkout WHERE ref=? AND mode=?').get(p.reference,c.mode);
  if(!row || (row.remote && row.remote!==p.id) || p.amount!==row.amount || !p.id)return res.sendStatus(409);
  if(db.prepare('SELECT 1 FROM doit_events WHERE id=?').get(event.id))return res.sendStatus(200);
  const verified=await request(root+'/'+encodeURIComponent(p.id),auth(c));
  if(verified.id!==p.id || verified.reference!==row.ref || verified.amount!==row.amount || verified.status!=='paid')return res.sendStatus(409);
  settle(row,p,event.id);res.sendStatus(200);
}
const safe=fn=>(req,res)=>Promise.resolve().then(()=>fn(req,res)).catch(()=>res.status(502).json({error:'Integrasi gagal. Periksa kunci, koneksi dan status layanan.'}));
function routes(r){
  const owner=L.requireRole('owner');
  r.get('/integrations',L.requireRole('owner','admin'),safe((req,res)=>{
    const channels=names.map(name=>{
      const c=config(name);
      return {name,enabled:c.enabled,mode:c.mode,email:c.email,sender:c.sender,stored:!!c.token,signed:!!c.secret};
    });
    res.json({channels,history:db.prepare('SELECT channel,state,at FROM deliveries ORDER BY id DESC LIMIT 8').all(),
      bills:db.prepare("SELECT ref,mode,state,amount,at FROM checkout ORDER BY (state='review') DESC,at DESC LIMIT 10").all()});
  }));
  r.post('/integrations/:name',owner,safe((req,res)=>{
    const n=req.params.name,b=req.body;
    if(!names.includes(n)||!req.is('application/json'))return res.sendStatus(400);
    const old=config(n),c={enabled:b.enabled===true,token:b.token?.trim()||old.token};
    if(n==='doit'){
      c.mode=b.mode==='live'?'live':'test';c.secret=b.secret?.trim()||old.secret;
      if((c.token && !c.token.startsWith('pb_'+c.mode+'_')) || (c.enabled && !c.secret) || (c.mode!==old.mode && !b.secret?.trim()))
        return res.status(400).json({error:'Sesuaikan API key dan signing secret dengan mode Doit.'});
      if(old.mode==='live' && (old.token!==c.token || old.secret!==c.secret) && db.prepare("SELECT 1 FROM checkout WHERE mode='live' AND state IN ('creating','pending')").get())
        return res.status(409).json({error:'Masih ada pembayaran live terbuka. Periksa transaksi sebelum mengganti kunci.'});
    }
    if(n==='mailketing'){
      if(!c.enabled&&db.prepare('SELECT 1 FROM v15_account a JOIN users u ON a.uid=u.id WHERE a.second=1 AND u.active=1').get())return res.status(409).json({error:'Nonaktifkan 2FA pengguna sebelum mematikan email.'});
      c.sender=b.sender?.trim();c.email=b.email?.trim();
      if(c.enabled && (!c.sender || !c.email?.includes('@')))return res.status(400).json({error:'Isi nama dan email pengirim.'});
    }
    if(c.enabled && !c.token)return res.status(400).json({error:'Kunci API wajib diisi.'});
    save(n,c);L.audit(req,'configure','integrations',null,{name:n,enabled:c.enabled,mode:c.mode});res.json({ok:true});
  }));
  r.post('/integrations/:name/test',owner,safe(async(req,res)=>{
    const n=req.params.name;
    if(!names.slice(0,2).includes(n)||!req.is('application/json'))return res.sendStatus(400);
    const c=config(n);
    if(!c.token || !req.body.target)return res.status(400).json({error:'Simpan kunci dan isi tujuan uji.'});
    await send(n,c,req.body.target,'Pesan uji PIH',req.user.id);res.json({ok:true});
  }));
  r.post('/checkout/:id',L.requireRole('klien','mitra'),safe(checkout));
}
async function reconcile(ref){
 const c=config('doit'),r=db.prepare("SELECT * FROM checkout WHERE ref=? AND mode=? AND state IN ('creating','pending')").get(ref,c.mode);
 if(!c.enabled||!r?.remote)throw Object.assign(Error('Transaksi belum memiliki ID aktif'),{status:409});
 const p=await request(root+'/'+encodeURIComponent(r.remote),auth(c));
 if(p.id!==r.remote||p.reference!==r.ref||p.amount!==r.amount||p.status!=='paid')throw Object.assign(Error('Pembayaran belum terverifikasi'),{status:409});
 settle(r,p,'manual-'+r.ref);
}
module.exports={config,save,reconcile,send,routes,hook:safe(hook),dispatch,mode};
