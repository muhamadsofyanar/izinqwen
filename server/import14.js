'use strict';
const {db,WF,REQ,getSetting,setSetting}=require('./db');
const {audit,requireRole}=require('./lib');
const crypto=require('node:crypto');
const clean=x=>String(x??'').trim();
function check(ok,msg){if(!ok)throw Error(msg)}
function number(x){
 if(!clean(x))return null;
 check(/^\d+$/.test(clean(x))&&Number.isSafeInteger(Number(x)),'Gunakan angka bulat tanpa pemisah.');
 return Number(x);
}
const reqs={...REQ,brief:[{key:'brief',label:'Uraian kebutuhan untuk konsultasi awal',kind:'field',required:true}],kosong:[]};
const identity=x=>[x.kind,x.code,['Beranda','Profil','SEO'].includes(x.kind)?'':x.title].map(clean).join('|').toLowerCase();
module.exports=(app,list,save)=>{
 app.post('/api/import14',requireRole('owner'),(req,res)=>{
  const {services,website,confirm}=req.body;
  let where='Excel';
  try{
   const result=db.transaction(()=>{
    check([services,website].every(a=>Array.isArray(a)&&a.length<=500)&&services.length+website.length,'Pilih 1–500 baris per lembar.');
    const seen=new Set(),changes=[],popular=[],pending=[],pages=[];
    const active=new Set(db.prepare('SELECT code FROM services WHERE active=1 AND archived=0').all().map(s=>s.code));
    for(const x of services){
     where='Layanan baris '+x.row;
     const code=clean(x.kode).toUpperCase(),name=clean(x.nama),cat=clean(x.kategori);
     check(/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code)&&!seen.has(code),'Kode tidak valid atau ganda.');seen.add(code);
     check(name&&cat&&name.length<=150&&cat.length<=150&&clean(x.deskripsi).length<=4000,'Nama atau kategori kosong, atau teks terlalu panjang.');
     const prices=[x.publik,x.minimum,x.mitra].map(number);
     check(prices.every(n=>n===null)||(prices.every(n=>n>0)&&prices[0]>=prices[1]&&prices[1]>=prices[2]),'Harga mitra ≤ minimum ≤ publik, atau kosongkan ketiganya.');
     const flow=clean(x.alur)||'ringkas',docs=clean(x.syarat)||'kosong';
     check(Object.hasOwn(WF,flow)&&Object.hasOwn(reqs,docs),'Periksa alur dan syarat.');
     const existing=db.prepare('SELECT id FROM services WHERE upper(code)=?').get(code);
     if(!existing){
      pending.push([code,name,cat,...prices,number(x.hpp),number(x.hari),clean(x.deskripsi),clean(x.catatan),JSON.stringify(WF[flow]),JSON.stringify(reqs[docs])]);
      active.add(code);
     }
     check(['','0','1'].includes(clean(x.populer)),'Populer harus 0 atau 1.');
     if(clean(x.populer)==='1'&&active.has(code))popular.push(code);
     changes.push([code,name,prices[0]===null?'Penawaran':'Rp'+prices[0].toLocaleString('id-ID'),existing?'Lewati':'Aktif']);
    }
    check(popular.length<=6,'Maksimal enam layanan populer.');
    const keys=new Set(list(true).map(identity)),input=new Set();
    for(const x of website){
     where='Website baris '+x.row;
     const kind=clean(x.jenis),code=clean(x.kode).toUpperCase(),title=clean(x.judul),result=clean(x.isi);
     check(['Beranda','Profil','SEO','Alur','Artikel','FAQ','Proyek','Paket','Wilayah','Testimoni'].includes(kind),'Jenis konten tidak didukung.');
     check(title&&result&&title.length<=160&&result.length<=8000,'Periksa judul dan isi.');
     check(['','0','1'].includes(clean(x.tayang)),'Tayang harus 0 atau 1.');
     check(!code||!['Beranda','Profil','Alur'].includes(kind),'Kosongkan kode untuk konten umum.');
     if(code||['Paket','Proyek'].includes(kind))check(active.has(code),'Kode layanan belum aktif. Impor layanan terlebih dahulu atau pilih keduanya.');
     const row={kind,code,title,result,price:number(x.harga)||0,city:clean(x.kota),province:clean(x.provinsi),year:clean(x.tahun),published:clean(x.tayang)==='1'};
     const key=identity(row);check(!input.has(key),'Konten ganda dalam Excel.');input.add(key);
     if(!keys.has(key))pages.push(row);
     changes.push([kind,title,code||'Umum',keys.has(key)?'Lewati':row.published?'Tayang':'Draf']);
    }
    const featured=getSetting('featured_services','')?'':popular.join(',');
    const token=crypto.createHash('sha256').update(JSON.stringify([changes,pending,pages,featured])).digest('hex');
    where='Impor';
    if(confirm){
     check(confirm===token,'Data berubah. Ulangi pratinjau.');
     const insert=db.prepare('INSERT INTO services(code,name,category,price,minimum,partner_default,cost,duration_days,description,rate_note,workflow,requirements,sequence,active) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1)');
     let seq=db.prepare('SELECT COALESCE(MAX(sequence),0) n FROM services').get().n;
     for(const args of pending)insert.run(...args,++seq);
     pages.slice().reverse().forEach(save);
     if(featured)setSetting('featured_services',featured);
     audit(req,'import','services',null,{services:pending.length,website:pages.length,featured});
    }
    return {token,changes,featured,services:pending.length,website:pages.length};
   })();
   res.json(result);
  }catch(e){res.status(400).json({error:where+' — '+e.message})}
 });
};
