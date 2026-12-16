'use strict';
const bcrypt=require('bcryptjs');
const {db,now}=require('./db');
const L=require('./lib');
module.exports=app=>{
 const owner=L.requireRole('owner');
 const exists=email=>['users','clients','partners'].some(t=>db.prepare('SELECT 1 FROM '+t+' WHERE lower(trim(email))=?').get(email));
 const attempts=new Map();
 const prune=setInterval(()=>{for(const [ip,v] of attempts)if(v.until<Date.now())attempts.delete(ip)},60000);prune.unref();
 app.post('/api/register',async(req,res,next)=>{
  if(process.env.REGISTRATION_ENABLED==='false')return res.status(403).json({error:'Pendaftaran sedang ditutup.'});
  if(!req.is('application/json'))return res.sendStatus(415);
  const b=req.body||{},role=b.role,name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase(),phone=String(b.phone||'').replace(/[ +()-]/g,'').replace(/^0/,'62'),pw=b.password;
  if(!['klien','mitra'].includes(role)||name.length<2||name.length>90||/[<>\x00-\x1f]/.test(name)||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||!/^628\d{7,11}$/.test(phone)||typeof pw!=='string'||pw.trim().length<12||Buffer.byteLength(pw)>72)
   return res.status(400).json({error:'Periksa nama, email, WhatsApp Indonesia dan kata sandi (12 karakter hingga 72 byte).'});
  let a=attempts.get(req.ip);
  if(!a||a.until<Date.now()){a={n:0,until:Date.now()+900000};attempts.set(req.ip,a)}
  if(++a.n>5)return res.status(429).json({error:'Silakan coba lagi dalam 15 menit.'});
  try{
   const hash=await bcrypt.hash(pw,12);
   const reg=!exists(email)&&db.prepare('INSERT OR IGNORE INTO registrations(name,email,phone,role,pass,created_at) VALUES(?,?,?,?,?,?)').run(name,email,phone,role,hash,now());
   if(reg?.changes&&role==='klien'&&b.ref){
    db.prepare("INSERT INTO v15_ref SELECT ?,id FROM partners WHERE code=? AND status='active' AND archived=0 LIMIT 1").run(reg.lastInsertRowid,String(b.ref));
   }
   res.status(202).json({ok:true});
  }catch(e){next(e)}
 });
 app.get('/api/registrations',owner,(req,res)=>res.set('Cache-Control','no-store').json(db.prepare('SELECT id,name,email,phone,role,created_at FROM registrations ORDER BY id').all()));
 app.post('/api/registrations/:id',owner,(req,res)=>{
  const action=req.body?.action;
  if(!req.is('application/json')||!['approve','reject'].includes(action))return res.sendStatus(400);
  db.transaction(()=>{
   const r=db.prepare('SELECT * FROM registrations WHERE id=?').get(req.params.id);
   if(!r)return res.status(404).json({error:'Permohonan sudah diproses.'});
   if(action==='approve'){
    if(exists(r.email))return res.status(409).json({error:'Email sudah digunakan. Periksa profil lama sebelum menolak permohonan.'});
    let client=null,partner=null;
    if(r.role==='klien')client=db.prepare("INSERT INTO clients(code,name,phone,email,source,created_at) VALUES(?,?,?,?,'website',?)").run(L.nextSimple('KLN','clients','code'),r.name,r.phone,r.email,now()).lastInsertRowid;
    else partner=db.prepare("INSERT INTO partners(code,name,pic,phone,email,tier,created_at) VALUES(?,?,?,?,?,'Silver',?)").run(L.nextSimple('MIT','partners','code'),r.name,r.name,r.phone,r.email,now()).lastInsertRowid;
    if(client)db.prepare('UPDATE clients SET partner_id=(SELECT partner FROM v15_ref WHERE reg=?) WHERE id=?').run(r.id,client);
    db.prepare('INSERT INTO users(name,email,phone,pass,role,client_id,partner_id,created_at) VALUES(?,?,?,?,?,?,?,?)').run(r.name,r.email,r.phone,r.pass,r.role,client,partner,now());
   }
   db.prepare('DELETE FROM v15_ref WHERE reg=?').run(r.id);
   db.prepare('DELETE FROM registrations WHERE id=?').run(r.id);
   L.audit(req,action,'registrations',r.id,{role:r.role});
  })();
  if(!res.headersSent)res.json({ok:true});
 });
};
