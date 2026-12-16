'use strict';
const {db,now,today,getSetting,setSetting}=require('./db');
const L=require('./lib'), bcrypt=require('bcryptjs');
const team=L.requireRole(...L.ADMIN_ROLES), ops=L.requireRole(...L.DOC_ROLES);
const clean=v=>typeof v==='string'?v.trim():'';
function validDate(v){
  return /^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
}
const bad=(res,error)=>res.status(400).json({error});
db.exec(`CREATE TABLE IF NOT EXISTS pih_tasks(
 id INTEGER PRIMARY KEY,title TEXT NOT NULL,assignee INTEGER NOT NULL,due TEXT NOT NULL,
 priority TEXT NOT NULL,status TEXT NOT NULL,steps TEXT NOT NULL,owner INTEGER NOT NULL,
 order_id INTEGER,lead_id INTEGER,created TEXT,revision INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS pih_notes(id INTEGER PRIMARY KEY,kind TEXT,ref INTEGER,author INTEGER,body TEXT,at TEXT);`);
module.exports=(r,wrap)=>{
  r.get('/deliveries',L.requireRole('owner','admin'),wrap((req,res)=>res.json(db.prepare("SELECT d.id,d.at,d.channel,d.state,coalesce(u.name,'Uji kanal') recipient FROM deliveries d LEFT JOIN users u ON u.id=d.uid ORDER BY d.id DESC LIMIT 500").all())));
  r.get('/account', wrap((req,res)=>res.json(db.prepare('SELECT name,email,phone,role FROM users WHERE id=?').get(req.user.id))));
  r.post('/account',wrap((req,res)=>{
    const id=req.user.id,name=clean(req.body.name),phone=clean(req.body.phone);
    if(!name||name.length>90||phone&&!/^\+?[0-9]{8,16}$/.test(phone))return bad(res,'Periksa nama dan nomor telepon.');
    const pass=req.body.password;
    if(!bcrypt.compareSync(String(req.body.current||''),db.prepare('SELECT pass FROM users WHERE id=?').get(id).pass))return bad(res,'Kata sandi saat ini salah.');
    if(pass&&(typeof pass!=='string'||pass.length<12||Buffer.byteLength(pass)>72))return bad(res,'Gunakan minimal 12 karakter dan maksimal 72 byte.');
    db.transaction(()=>{
      db.prepare('UPDATE users SET name=?,phone=? WHERE id=?').run(name,phone,id);
      if(pass){
        db.prepare('DELETE FROM v15_codes WHERE uid=?').run(id);
        db.prepare('DELETE FROM recovery9 WHERE uid=?').run(id);
        db.prepare('UPDATE users SET pass=? WHERE id=?').run(bcrypt.hashSync(pass,12),id);
        db.prepare('DELETE FROM sessions WHERE user_id=? AND sid<>?').run(id,req.cookies.ih_sid);
      }
      L.audit(req,'profile','users',id,{passwordChanged:!!pass});
    })();
    res.json({ok:true});
  }));
  r.get('/pulse',team,wrap((req,res)=>{
    const month=req.query.month||today().slice(0,7);
    if(!validDate(month+'-01'))return bad(res,'Bulan tidak valid.');
    const orders=db.prepare("SELECT substr(ordered_at,1,10) day,sum(total) value,count(*) n FROM orders WHERE status!='cancelled' AND archived=0 AND substr(ordered_at,1,7)=? GROUP BY day ORDER BY day").all(month);
    const clients=db.prepare("SELECT count(*) n FROM clients WHERE archived=0 AND substr(created_at,1,7)=?").get(month).n;
    const staff=db.prepare("SELECT coalesce(u.name,'Belum ditugaskan') name,count(*) n,sum(CASE WHEN o.status='completed' THEN 1 ELSE 0 END) done FROM orders o LEFT JOIN users u ON u.id=o.pic_id WHERE o.archived=0 AND o.status!='cancelled' AND substr(o.ordered_at,1,7)=? GROUP BY o.pic_id").all(month);
    const deadlines=L.DOC_ROLES.includes(req.user.role)?db.prepare("SELECT id,code,due_at FROM orders WHERE archived=0 AND status NOT IN ('completed','cancelled') AND due_at IS NOT NULL AND due_at!='' ORDER BY due_at LIMIT 5").all():[];
    res.json({month,orders,staff,clients,deadlines,day:today(),target:Number(getSetting('target_'+month,0))});
  }));
  r.post('/pulse',L.requireRole('owner'),wrap((req,res)=>{
    const {month,target}=req.body;
    if(!validDate(month+'-01')||!Number.isSafeInteger(target)||target<0)return bad(res,'Periksa bulan dan target.');
    setSetting('target_'+month,target);L.audit(req,'target','settings',null,{month,target});res.json({ok:true});
  }));
  r.get('/tasks',ops,wrap((req,res)=>{
    const staff=db.prepare("SELECT id,name FROM users WHERE active=1 AND role IN ('owner','admin','docs','ops')").all();
    const tasks=db.prepare('SELECT t.*,u.name pic,o.code FROM pih_tasks t JOIN users u ON u.id=t.assignee LEFT JOIN orders o ON o.id=t.order_id ORDER BY t.due,t.id').all().map(t=>({...t,steps:JSON.parse(t.steps)}));
    res.json({tasks,staff,day:today()});
  }));
  r.post('/tasks',ops,wrap((req,res)=>{
    const b=req.body,id=req.user.id,mgr=['owner','admin'].includes(req.user.role);
    const old=b.id?db.prepare('SELECT * FROM pih_tasks WHERE id=?').get(b.id):null;
    if(b.id&&!old)return res.sendStatus(404);
    if(!mgr&&(b.assignee!==id||old&&old.assignee!==id))return res.status(403).json({error:'Hanya pengelola dapat menugaskan anggota lain.'});
    if(old&&old.revision!==b.revision)return res.status(409).json({error:'Tugas berubah. Muat ulang sebelum menyimpan.'});
    if(!clean(b.title)||b.title.length>170||!validDate(b.due)||!['Biasa','Tinggi','Mendesak'].includes(b.priority)||!['Baru','Berjalan','Selesai'].includes(b.status)||
      !db.prepare("SELECT id FROM users WHERE id=? AND active=1 AND role IN ('owner','admin','ops','docs')").get(b.assignee)||
      !Array.isArray(b.steps)||b.steps.length>40||b.steps.some(s=>!clean(s?.text)||s.text.length>160||typeof s.done!=='boolean'))return bad(res,'Data tugas tidak lengkap atau tidak valid.');
    if(b.status==='Selesai'&&b.steps.some(s=>!s.done))return bad(res,'Centang semua subtugas terlebih dahulu.');
    if(b.order_id&&!db.prepare('SELECT id FROM orders WHERE id=? AND archived=0').get(b.order_id)||b.lead_id&&!db.prepare('SELECT id FROM leads WHERE id=? AND archived=0').get(b.lead_id))return bad(res,'Referensi tidak ditemukan.');
    const vals=[clean(b.title),b.assignee,b.due,b.priority,b.status,JSON.stringify(b.steps),b.order_id||null,b.lead_id||null];
    const tid=db.transaction(()=>{
      let key=old?.id;
      if(old)db.prepare('UPDATE pih_tasks SET title=?,assignee=?,due=?,priority=?,status=?,steps=?,order_id=?,lead_id=?,revision=revision+1 WHERE id=?').run(...vals,key);
      else key=Number(db.prepare('INSERT INTO pih_tasks(title,assignee,due,priority,status,steps,order_id,lead_id,owner,created) VALUES(?,?,?,?,?,?,?,?,?,?)').run(...vals,id,now()).lastInsertRowid);
      L.audit(req,old?'task_update':'task_create','pih_tasks',key,{status:b.status,assignee:b.assignee});
      return key;
    })();
    res.json({id:tid});
  }));
  for(const kind of ['team','client','lead']){
    const role=kind==='lead'?L.requireRole('owner','admin','ops'):team;
    function check(req,res,next){
      const ref=Number(req.params.ref);
      if(!Number.isSafeInteger(ref)||(kind==='team'?ref!==0:!db.prepare('SELECT id FROM '+(kind==='client'?'clients':'leads')+' WHERE archived=0 AND id=?').get(ref)))return res.sendStatus(404);
      next();
    }
    const url='/notes/'+kind+'/:ref';
    r.get(url,role,check,wrap((req,res)=>res.json(db.prepare('SELECT n.id,n.body,n.at,u.name FROM pih_notes n JOIN users u ON u.id=n.author WHERE n.kind=? AND n.ref=? ORDER BY n.id DESC LIMIT 100').all(kind,Number(req.params.ref)).reverse())));
    r.post(url,role,check,wrap((req,res)=>{
      const msg=clean(req.body.message);
      if(!msg||msg.length>1500)return bad(res,'Pesan harus berisi 1–1500 karakter.');
      db.prepare('INSERT INTO pih_notes(kind,ref,author,body,at) VALUES(?,?,?,?,?)').run(kind,Number(req.params.ref),req.user.id,msg,now());
      L.audit(req,'note',kind,Number(req.params.ref),{});res.json({ok:true});
    }));
  }
};
