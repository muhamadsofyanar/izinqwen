'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync,backup}=require('node:sqlite');
async function snapshot(data,storage,parent){
 const source=path.join(data,'izinhukum.db');
 if(!fs.statSync(source).isFile()||!fs.statSync(storage).isDirectory())throw Error('Periksa folder data dan storage');
 fs.mkdirSync(parent,{recursive:true,mode:0o700});
 const rel=path.relative(fs.realpathSync(storage),fs.realpathSync(parent));
 if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('Simpan cadangan di luar storage');
 const out=fs.mkdtempSync(path.join(parent,'PIH-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'));
 const dest=path.join(out,'data','izinhukum.db');
 fs.mkdirSync(path.dirname(dest));
 const db=new DatabaseSync(source,{readOnly:true});
 try{await backup(db,dest)}finally{db.close()}
 const check=new DatabaseSync(dest);
 try{
  check.exec('PRAGMA journal_mode=DELETE');
  if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Database rusak');
 }finally{check.close()}
 const manifest={};
 function copy(dir,relative){
  fs.mkdirSync(path.join(out,relative),{recursive:true});
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const src=path.join(dir,entry.name),sub=path.join(relative,entry.name);
   if(entry.isDirectory())copy(src,sub);
   else if(entry.isFile())fs.copyFileSync(src,path.join(out,sub));
   else throw Error('File khusus tidak didukung: '+sub);
  }
 }
 const key=path.join(data,'integrations.key');
 if(fs.existsSync(key))fs.copyFileSync(key,path.join(out,'data','integrations.key'));
 copy(storage,'storage');
 for(const file of fs.readdirSync(out,{recursive:true})){
  const full=path.join(out,file);
  if(!fs.statSync(full).isFile())continue;
  const hash=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(full))hash.update(chunk);
  manifest[file]=hash.digest('hex');
 }
 fs.writeFileSync(path.join(out,'SHA256.json'),JSON.stringify(manifest,null,2));
 return out;
}
module.exports=snapshot;
if(require.main===module)snapshot(process.env.DATA_DIR||'data',process.env.STORAGE_DIR||'storage',process.env.BACKUP_DIR||'backups')
 .then(dir=>console.log('Cadangan selesai:',path.resolve(dir))).catch(e=>{console.error('Cadangan gagal:',e.message);process.exitCode=1});
