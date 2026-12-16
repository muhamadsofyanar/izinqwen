'use strict';
const excel14={
 Layanan:'kode kategori nama publik minimum mitra catatan hpp hari deskripsi alur syarat populer'.split(' '),
 Website:'jenis judul isi kode tayang harga kota provinsi tahun'.split(' ')
};
function read14(book,name){
 const sheet=book.getWorksheet(name),cols=excel14[name],out=[];
 if(!sheet)throw Error('Tab '+name+' tidak ditemukan. Pakai PIH-Isi-Awal.xlsx atau hilangkan centang tab yang tidak tersedia.');
 if(sheet.rowCount>501||cols.some((k,i)=>sheet.getCell(1,i+1).text.trim()!==k))throw Error(name+' · Gunakan format asli dan maksimal 500 baris.');
 sheet.eachRow((r,n)=>{
  if(n===1)return;
  const obj={row:n};
  cols.forEach((k,i)=>{
   const v=r.getCell(i+1).value;
   if(v!=null&&!['string','number'].includes(typeof v))throw Error(name+' baris '+n+' · Gunakan teks atau angka biasa pada '+k+'.');
   obj[k]=v??'';
  });
  if(cols.some(k=>String(obj[k]).trim()))out.push(obj);
 });
 return out;
}
function mount14(v){
 const box=document.createElement('details');box.open=true;box.className='card';box.style.marginBottom='16px';
 box.innerHTML=`<summary style="cursor:pointer;font-weight:700">Impor Excel · Layanan dan landing page</summary>
 <p>Pilih PIH-Isi-Awal.xlsx. Unggah satu file .xlsx hingga 3 MB. Kode layanan dan konten yang sudah ada akan dilewati. Periksa harga dan status tayang sebelum menyimpan.</p>
 <div class="cmsrow"><input aria-label="Pilih Excel" type="file" accept=".xlsx">
 <label><input type="checkbox" checked> Layanan</label><label><input type="checkbox" checked> Website</label>
 <button class="btn gold sm">Pratinjau</button><button class="btn ghost sm">Unduh format kosong</button></div>
 <div role="status" style="margin-top:12px"></div></details>`;
 (v.querySelector('.page-head')||v.firstElementChild).after(box);
 const [file,svc,web]=box.querySelectorAll('input'),[preview,template]=box.querySelectorAll('button'),out=box.querySelector('[role=status]');
 let rev=0;box.onchange=()=>{rev++;out.replaceChildren()};
 template.onclick=async()=>{
  try{await excel();const book=new ExcelJS.Workbook();
   for(const [name,cols] of Object.entries(excel14)){
    const s=book.addWorksheet(name);s.addRow(cols);s.columns.forEach(c=>c.width=24);
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));a.download='Format-PIH.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }catch(e){err(e)}
 };
 preview.onclick=async()=>{
  const revision=++rev;
  try{
   const f=file.files[0];if(!f||f.size>3000000||!f.name.toLowerCase().endsWith('.xlsx'))throw Error('Pilih file .xlsx maksimal 3 MB.');
   preview.disabled=true;out.textContent='Memeriksa Excel…';await excel();
   const book=new ExcelJS.Workbook();await book.xlsx.load(await f.arrayBuffer());
   const body={services:svc.checked?read14(book,'Layanan'):[],website:web.checked?read14(book,'Website'):[]};
   const send=data=>api('/api/import14',{method:'POST',body:data});
   const p=await send(body);if(revision!==rev)return;
   const n=p.services+p.website;
   out.innerHTML=`<b>${p.services} layanan baru · ${p.website} konten baru · ${p.changes.length-n} dilewati</b>
   <p>${p.featured?'Layanan populer: '+esc(p.featured):'Pilihan layanan populer tetap.'}</p>
   <div style="max-height:320px;overflow:auto"><table class="tbl"><thead><tr><th>Kode / jenis</th><th>Nama / judul</th><th>Harga / kode</th><th>Status</th></tr></thead>
   <tbody>${p.changes.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>
   <button class="btn gold" style="margin-top:14px" ${n||p.featured?'':'disabled'}>Impor sekarang</button>`;
   out.querySelector('button').onclick=async e=>{
    if(revision!==rev||!confirm('Simpan hasil pratinjau dan terbitkan baris berstatus Aktif atau Tayang?'))return;
    e.target.disabled=true;preview.disabled=true;
    try{await send({...body,confirm:p.token});ok('Impor berhasil · '+n+' baris baru');render()}
    catch(ex){out.textContent=ex.message}finally{preview.disabled=false}
   };
  }catch(e){out.textContent=e.message}finally{preview.disabled=false}
 };
}
if(typeof module!=='undefined')module.exports={excel14,read14};
