'use strict';
const {db}=require('./db'),L=require('./lib'),bcrypt=require('bcryptjs'),crypto=require('node:crypto');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
module.exports=app=>{
 db.exec('CREATE TABLE IF NOT EXISTS recovery9(uid INTEGER PRIMARY KEY,token TEXT UNIQUE,expires INTEGER)');
 app.post('/api/auth/issue',L.requireRole('owner'),(req,res)=>{
  const {id,current}=req.body;
  const account=db.prepare("SELECT id FROM users WHERE id=? AND active=1 AND role!='owner'").get(id);
  if(!account||!bcrypt.compareSync(String(current||''),db.prepare('SELECT pass FROM users WHERE id=?').get(req.user.id).pass))return res.status(403).json({error:'Akun atau konfirmasi pemilik tidak sesuai.'});
  const token=crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT OR REPLACE INTO recovery9(uid,token,expires) VALUES(?,?,?)').run(id,sha(token),Date.now()+900000);
  L.audit(req,'issue_reset','users',id,{});
  res.set('Cache-Control','no-store').json({token});
 });
 app.post('/api/auth/recover',(req,res)=>{
  const {token,password}=req.body;
  if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token)||typeof password!=='string'||password.length<12||Buffer.byteLength(password)>72)return res.status(400).json({error:'Periksa kode dan gunakan kata sandi 12–72 byte.'});
  const user=db.prepare("SELECT uid FROM recovery9 r JOIN users u ON u.id=r.uid WHERE token=? AND expires>? AND u.active=1 AND u.role!='owner'").get(sha(token),Date.now());
  if(!user)return res.status(400).json({error:'Kode salah atau kedaluwarsa.'});
  db.transaction(()=>{
   db.prepare('UPDATE users SET pass=? WHERE id=?').run(bcrypt.hashSync(password,12),user.uid);
   db.prepare('DELETE FROM v15_codes WHERE uid=?').run(user.uid);
   db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.uid);
   db.prepare('DELETE FROM recovery9 WHERE uid=?').run(user.uid);
   L.audit(req,'reset_password','users',user.uid,{});
  })();
  res.json({ok:true});
 });
};
