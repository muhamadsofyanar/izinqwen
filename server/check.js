'use strict';
delete process.env.RESTORE_FROM;
delete process.env.IH_S3_BUCKET;
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'pih-check-'));
const password=crypto.randomBytes(24).toString('hex');
Object.assign(process.env,{PORT:'0',HOST:'127.0.0.1',DATA_DIR:tmp,STORAGE_DIR:path.join(tmp,'files'),OWNER_EMAIL:'owner@example.invalid',OWNER_PASSWORD:password,BRAND_PHONE:'628000000000',SESSION_COOKIE_SECURE:'true',NODE_ENV:'production',REGISTRATION_ENABLED:'true'});
const server=require('./index'),{db,initialize}=require('./db');
server.once('listening',async()=>{
 try{
 const base='http://127.0.0.1:'+server.address().port;
 async function call(url,body,cookie='',status=200){
  const r=await fetch(base+url,{method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const text=await r.text();assert.equal(r.status,status,url+' '+text.slice(0,80));
  if(url==='/api/auth/login'&&r.ok){const h=r.headers.get('set-cookie');assert.match(h,/Secure/);return h.split(';')[0]}
  return r.headers.get('content-type').includes('application/json')?JSON.parse(text):text;
 }
 const count=t=>db.prepare('SELECT COUNT(*) n FROM '+t).get().n;
 assert.equal(count('users'),1);
 for(const t of ['clients','partners','orders','leads','vendors','services','documents','invoices','payments','pih_tasks','registrations','web_content'])assert.equal(count(t),0,t);
 await call('/healthz');await call('/');await call('/login');assert.match(await call('/daftar'),/Kirim permohonan/);
 assert.deepEqual(await call('/api/public/services'),[]);
 const login=(email,status)=>call('/api/auth/login',{email,password},'',status);
 const owner=await login(process.env.OWNER_EMAIL);
 for(const route of ['dashboard','services','board','tasks','bootstrap','users'])await call('/api/'+route,null,owner);
 const apply=(role,email,status=202)=>call('/api/register',{name:'QA',role,email,password,phone:process.env.BRAND_PHONE},'',status);
 await apply('owner','x@example.invalid',400);
 await call('/api/registrations',null,'',401);
 for(const role of ['klien','mitra']){
  const email=role+'@example.invalid';
  await apply(role,email);await apply(role,email);await login(email,401);
  const list=await call('/api/registrations',null,owner);assert.equal(list.length,1);assert(!('pass' in list[0]));
  await call('/api/registrations/'+list[0].id,{action:'approve'},owner);
  const cookie=await login(email);
  await call('/api/registrations',null,cookie,403);
  await call('/api/portal/'+(role==='klien'?'client':'partner')+'/home',null,cookie);
 }
 await apply('mitra','declined@example.invalid');
 await call('/api/registrations/'+db.prepare('SELECT id FROM registrations').get().id,{action:'reject'},owner);
 assert.equal(count('registrations'),0);
 assert.equal(count('users'),3);assert.equal(count('clients'),1);assert.equal(count('partners'),1);
 await call('/api/services',{code:'QA',name:'QA',category:'QA',price:3,minimum:2,partner_default:1},owner);
 assert.equal((await call('/api/public/services')).length,1);
 delete process.env.OWNER_PASSWORD;initialize();assert.equal(count('users'),3);
 console.log('Lulus: database kosong, login, persetujuan, penolakan, portal, katalog, inisialisasi ulang.');
 }finally{server.close();fs.rmSync(tmp,{recursive:true,force:true})}
});
