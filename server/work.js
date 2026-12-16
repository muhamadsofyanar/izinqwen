'use strict';
const {db,now,today,addDays,STORAGE_DIR}=require('./db');
const L=require('./lib'),fs=require('node:fs'),path=require('node:path'),{crc32}=require('node:zlib');
db.exec(`CREATE TABLE IF NOT EXISTS outputs(oid INTEGER PRIMARY KEY,cats TEXT);
CREATE TABLE IF NOT EXISTS reminders(k TEXT PRIMARY KEY);`);
const kinds=['AKTA','SK','NPWP','NIB','PERUBAHAN','LAINNYA'];
function required(id){
  const saved=db.prepare('SELECT cats FROM outputs WHERE oid=?').get(id);
  if(saved)return JSON.parse(saved.cats);
  const services=db.prepare('SELECT i.name,s.code FROM items i LEFT JOIN services s ON s.id=i.service_id WHERE i.order_id=?').all(id);
  const result=new Set();
  for(const s of services){
    if(/^SVC-PTP/.test(s.code)||/PT Perorangan/i.test(s.name))['SK','NPWP','NIB'].forEach(c=>result.add(c));
    else if(/pendirian/i.test(s.name)||/^SVC-(PT|CV|YYS)(-|$)/.test(s.code))kinds.slice(0,4).forEach(c=>result.add(c));
    else for(const c of ['NIB','NPWP'])if(s.name.toUpperCase().includes(c))result.add(c);
  }
  return [...result];
}
function board(user){
  return db.prepare(`SELECT o.id,o.code,o.status,o.ordered_at,o.data_complete_at,o.pic_id,o.due_at,c.name client,u.name pic,p.name partner,
    (SELECT group_concat(name, ' + ') FROM items WHERE order_id=o.id) services
    FROM orders o JOIN clients c ON c.id=o.client_id LEFT JOIN users u ON u.id=o.pic_id LEFT JOIN partners p ON p.id=o.partner_id
    WHERE o.archived=0 AND o.status!='cancelled' ORDER BY o.due_at,o.id DESC`).all().map(o=>{
    const steps=db.prepare('SELECT s.name,s.status,s.kind FROM stages s JOIN items i ON i.id=s.item_id WHERE i.order_id=? ORDER BY i.id,s.idx').all(o.id);
    const stage=steps.find(s=>['active','revision','waiting'].includes(s.status))||steps.find(s=>s.status!=='done');
    const percent=steps.length?Math.round(100*steps.filter(s=>s.status==='done').length/steps.length):0;
    const docs=db.prepare('SELECT category,state FROM documents WHERE order_id=? AND archived=0').all(o.id).filter(x=>L.canSeeDocument(user,x));
    const missing=required(o.id).filter(cat=>!docs.some(d=>d.category===cat));
    const lane=o.status==='completed'?5:o.status==='draft'?0:o.status==='on_hold'?3:!o.data_complete_at?1:
      stage?.kind==='qa'||stage?.status==='revision'?3:stage||!steps.length?2:missing.length?3:4;
    return {...o,percent,missing,lane,step:stage?.name,review:docs.filter(d=>d.state==='review'||d.state==='draft').length};
  });
}
function remind(){
  const soon=addDays(today(),2);
  const orderDeadline=addDays(today(),require('./core16').read('rules').sla??2);
  function once(k,fn){if(db.prepare('INSERT OR IGNORE INTO reminders VALUES(?)').run(k).changes)fn();}
  for(const o of db.prepare("SELECT * FROM orders WHERE archived=0 AND status NOT IN ('completed','cancelled') AND due_at<=?").all(orderDeadline)){
    once('order'+o.id+o.due_at,()=>{
      const ids=new Set(db.prepare("SELECT id FROM users WHERE role IN ('owner','admin') AND active=1").all().map(x=>x.id));
      if(o.pic_id)ids.add(o.pic_id);
      for(const uid of ids)L.notify(uid,'Tenggat pekerjaan',o.code+' • '+o.due_at,'#/admin/orders/'+o.id);
    });
  }
  for(const o of db.prepare("SELECT id,code,client_id,partner_id FROM orders WHERE archived=0 AND data_complete_at IS NULL AND status IN ('confirmed','in_progress')").all()){
    for(const u of db.prepare("SELECT id,role FROM users WHERE active=1 AND ((role='klien' AND client_id=?) OR (role='mitra' AND partner_id=?))").all(o.client_id,o.partner_id)){
      once('requirements-'+o.id+'-'+u.id,()=>L.notify(u.id,'Persyaratan belum lengkap',o.code,'#/'+u.role+'/orders/'+o.id));
    }
  }
  for(const t of db.prepare(`SELECT t.id,t.due_at,i.audience,i.code,u.id uid FROM terms t JOIN invoices i ON i.id=t.invoice_id
    JOIN users u ON u.role=i.audience AND ((i.audience='mitra' AND u.partner_id=i.partner_id) OR (i.audience='klien' AND u.client_id=i.client_id))
    WHERE u.active=1 AND i.status IN ('issued','partial') AND t.paid<t.amount AND t.due_at<=?`).all(soon)){
    once('term-'+t.id+'-'+t.uid+'-'+t.due_at,()=>L.notify(t.uid,'Pengingat jatuh tempo',t.code+' • '+t.due_at,'#/'+t.audience+'/billing'));
  }
}
// ZIP32, stored entries with UTF-8 filenames.
function archive(files){
  const blocks=[],directory=[];let offset=0;
  for(const f of files){
    const name=f.entry?Buffer.from(f.entry):Buffer.from(f.id+'-'+f.title.replace(/[^\p{L}\p{N} _-]/gu,'_').slice(0,100)+path.extname(f.path));
    const data=f.entry?Buffer.from(f.content):fs.readFileSync(f.path),h=Buffer.alloc(30),d=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20,4);h.writeUInt16LE(2048,6);h.writeUInt16LE(33,12);
    h.writeUInt32LE(crc32(data),14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(name.length,26);
    d.writeUInt32LE(0x02014b50);d.writeUInt16LE(20,4);h.copy(d,6,4,30);d.writeUInt32LE(offset,42);
    blocks.push(h,name,data);directory.push(d,name);offset+=h.length+name.length+data.length;
  }
  const end=Buffer.alloc(22),dir=Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...blocks,dir,end]);
}
module.exports=(r,wrap)=>{
  const team=L.requireRole(...L.DOC_ROLES),manage=L.requireRole('owner','admin');
  r.get('/board',team,wrap((req,res)=>res.json({rows:board(req.user),day:today(),staff:db.prepare("SELECT id,name FROM users WHERE active=1 AND role IN ('owner','admin','ops','docs')").all()})));
  r.post('/board/:id',manage,wrap((req,res)=>{
    const {pic,due}=req.body;
    if(!db.prepare("SELECT 1 FROM users WHERE id=? AND active=1 AND role IN ('owner','admin','ops','docs')").get(pic)||!/^\d{4}-\d\d-\d\d$/.test(due)||!db.prepare('SELECT 1 FROM orders WHERE id=?').get(req.params.id))return res.status(400).json({error:'Periksa penanggung jawab dan tenggat.'});
    db.prepare('UPDATE orders SET pic_id=?,due_at=? WHERE id=?').run(pic,due,req.params.id);
    L.notify(pic,'Penugasan pesanan','Tenggat '+due,'#/admin/orders/'+req.params.id);
    L.audit(req,'assign','orders',req.params.id,{pic,due});res.json({ok:true});
  }));
  r.post('/outputs/:id',manage,wrap((req,res)=>{
    const cats=req.body.cats;
    if(!Array.isArray(cats)||!cats.every(c=>kinds.includes(c)))return res.sendStatus(400);
    db.prepare('INSERT OR REPLACE INTO outputs VALUES(?,?)').run(req.params.id,JSON.stringify([...new Set(cats)]));
    L.audit(req,'outputs','orders',req.params.id,{cats});res.json({ok:true});
  }));
  r.get('/folders/:id/zip',wrap((req,res)=>{
    const files=db.prepare(`SELECT d.*,v.path,v.size FROM documents d JOIN doc_versions v ON v.document_id=d.id AND v.version=d.version
      JOIN orders o ON o.id=d.order_id AND o.client_id=d.client_id WHERE d.order_id=? AND d.archived=0`).all(req.params.id).filter(f=>L.canSeeDocument(req.user,f));
    if(!files.length)return res.sendStatus(404);
    if(files.length>1000 || files.reduce((a,f)=>a+fs.statSync(f.path).size,0)>64*1024*1024)return res.status(413).send('Folder melebihi 64 MB. Unduh berkas satu per satu.');
    const buf=archive(files);
    for(const f of files)db.prepare('INSERT INTO doc_access(document_id,user_id,action,ip,at) VALUES(?,?,?,?,?)').run(f.id,req.user.id,'zip',req.ip,now());
    res.set('Cache-Control','no-store').attachment('PIH-'+Number(req.params.id)+'.zip').send(buf);
  }));
  const upload=require('multer')({dest:path.join(STORAGE_DIR,'tmp'),limits:{fileSize:15*1024*1024}});
  r.post('/requirements/:id',L.requireRole('klien','mitra'),upload.single('file'),wrap((req,res)=>{
    const o=db.prepare('SELECT * FROM orders WHERE id=? AND archived=0').get(req.params.id),u=req.user;
    if(!req.file)return res.sendStatus(400);
    if(!o || !(u.role==='klien'?u.client_id && o.client_id===u.client_id:u.partner_id && o.partner_id===u.partner_id)){
      fs.unlinkSync(req.file.path);return res.sendStatus(403);
    }
    const file=L.storeFile(req.file.path,req.file.originalname);
    db.transaction(()=>{
      const id=db.prepare("INSERT INTO documents(client_id,order_id,category,title,state,uploaded_by,created_at) VALUES(?,?,'SYARAT_PORTAL',?,'review',?,?)").run(o.client_id,o.id,req.file.originalname,u.id,now()).lastInsertRowid;
      db.prepare("INSERT INTO doc_versions(document_id,version,filename,path,mime,size,sha,reason,uploaded_by,created_at) VALUES(?,1,?,?,?,?,?,'Persyaratan portal',?,?)").run(id,file.filename,file.path,file.mime,file.size,file.sha,u.id,now());
      L.audit(req,'requirement','documents',id,{order:o.id});
      L.notifyRoles(['owner','admin','docs'],'Persyaratan perlu diperiksa',o.code,'#/admin/orders/'+o.id);
    })();
    res.json({ok:true});
  }));
  const tick=()=>{try{if(require('./core16').enabled('automation'))remind();}catch(e){console.error('Gagal memeriksa tenggat',e.message);}};
  tick();setInterval(tick,3600000).unref();
};
module.exports.required=required;
module.exports.archive=archive;
