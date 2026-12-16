'use strict';
const states11={draft:'Pesanan baru',confirmed:'Dikonfirmasi',in_progress:'Diproses',on_hold:'Ditunda',completed:'Selesai'};
const moves11={draft:['confirmed'],confirmed:['in_progress','on_hold'],in_progress:['on_hold','completed'],on_hold:['in_progress'],completed:[]};
function controls11(o){
 if(!['owner','admin','ops'].includes(BOOT.user.role)||!moves11[o.status]?.length)return '';
 return `<div class="move11"><button type="button" class="grip11" aria-label="Seret pesanan ${esc(o.code)} atau pilih status">⠿ Seret</button><select class="inp" aria-label="Pindahkan ${esc(o.code)}"><option value="">Pindahkan…</option>${moves11[o.status].map(k=>`<option value="${k}">${states11[k]}</option>`).join('')}</select></div>`;
}
function connect11(root,rows,paint){
 let busy=false;
 async function move(card,to){
  const o=rows.find(r=>r.id===Number(card.dataset.order));
  if(!o||!to||to===o.status||busy)return;
  if(!moves11[o.status].includes(to)){err(new Error('Tujuan tidak tersedia. Lihat pilihan Pindahkan.'));return}
  const reason=to==='on_hold'?prompt('Alasan penundaan')?.trim():'';
  if(to==='on_hold'&&!reason)return;
  if(!confirm(o.code+' · '+states11[o.status]+' → '+states11[to]+'?'))return;
  busy=true;
  try{
   await postPIH('/api/board/'+o.id+'/transition',{from:o.status,to,reason});
   const fresh=await api('/api/board');
   if(!root.isConnected)return;
   rows.splice(0,rows.length,...fresh.rows);
   paint();
   const updated=root.querySelector('[data-order="'+o.id+'"]');
   updated?.classList.add('arrival11');
   updated?.scrollIntoView({block:'nearest',inline:'nearest'});
   ok('Status tersimpan · '+states11[to]);
  }catch(e){err(e)}finally{busy=false}
 }
 for(const handle of root.querySelectorAll('.grip11')){
  const card=handle.closest('article'),select=handle.nextElementSibling;
  select.onchange=()=>{const to=select.value;select.value='';move(card,to)};
  handle.onclick=()=>select.focus();
  card.onpointerdown=e=>{
   if(busy||!e.isPrimary||e.button!==0||e.target.closest('a,select,button:not(.grip11)')||
      (e.pointerType==='touch'&&!handle.contains(e.target)))return;
   const capture=handle.contains(e.target)?handle:card;
   const startX=e.clientX,startY=e.clientY;
   let ghost,target,frame,x=startX,y=startY;
   const allowed=moves11[rows.find(o=>o.id===Number(card.dataset.order)).status];
   function hit(){
    const lane=document.elementFromPoint(x,y)?.closest('#lanes [data-dest]');
    target?.classList.remove('aim11');
    target=lane;target?.classList.add('aim11');
   }
   function scroll(){
    const r=root.getBoundingClientRect();
    root.scrollLeft+=x>r.right-42?12:x<r.left+42?-12:0;
    hit();frame=requestAnimationFrame(scroll);
   }
   function drag(ev){
    if(ev.pointerId!==e.pointerId)return;
    x=ev.clientX;y=ev.clientY;
    if(!ghost){
     if(Math.hypot(x-startX,y-startY)<6)return;
     ghost=document.createElement('div');ghost.className='ghost11';
     ghost.textContent=card.querySelector('a').textContent;
     document.body.append(ghost);card.style.opacity='.45';
     for(const lane of root.children)if(allowed.includes(lane.dataset.dest))lane.classList.add('valid11');
     scroll();
    }
    ghost.style.transform='translate('+ (x+8)+'px,'+(y+8)+'px)';
   }
   function end(ev){
    if(ev.pointerId!==e.pointerId)return;
    capture.onpointermove=capture.onpointerup=capture.onpointercancel=capture.onlostpointercapture=null;
    document.removeEventListener('keydown',escape);
    if(capture.hasPointerCapture(e.pointerId))capture.releasePointerCapture(e.pointerId);
    cancelAnimationFrame(frame);ghost?.remove();card.style.opacity='';
    for(const lane of root.children)lane.classList.remove('valid11','aim11');
    if(ghost&&ev.type==='pointerup')move(card,document.elementFromPoint(ev.clientX,ev.clientY)?.closest('#lanes [data-dest]')?.dataset.dest);
   }
   function escape(ev){if(ev.key==='Escape')end(e)}
   capture.setPointerCapture(e.pointerId);
   document.addEventListener('keydown',escape);
   capture.onpointermove=drag;
   capture.onpointerup=capture.onpointercancel=capture.onlostpointercapture=end;
  };
 }
}
