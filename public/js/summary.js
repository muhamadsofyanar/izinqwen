'use strict';
function invoiceOverview(invoices, day = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())) {
  const bills = invoices.filter(i => i.status !== 'void');
  let total=0,paid=0;
  const open=[];
  for(const i of bills){
    total+=i.total;
    paid+=Math.min(i.total,i.terms.reduce((a,t)=>a+t.paid,0));
    for(const t of i.terms) if(t.amount>t.paid && t.due_at)
      open.push({...t,code:i.code,left:t.amount-t.paid});
  }
  open.sort((a,b)=>a.due_at.localeCompare(b.due_at));
  return {bills,total,paid,left:total-paid,percent:total?Math.floor(100*paid/total):0,first:open[0],late:open.filter(t=>t.due_at<day).length,day};
}
function billingView(invoices){
  const {bills,total,paid,left,percent,first,late,day}=invoiceOverview(invoices);
  const boxes=[['Total tagihan',money(total),'gold'],['Sudah dialokasikan',money(paid),'green'],['Sisa tagihan',money(left),'red'],['Progres pelunasan',total?percent+'%':'—','blue']];
  return `<div class="kpis billstats">${boxes.map(([label,value,c])=>`<div class="kpi ${c}"><small>${label}</small><b>${value}</b></div>`).join('')}</div>
    ${first?`<div class="card focusline"><div><strong>${late?late+' termin terlambat':first.due_at===day?'Jatuh tempo hari ini':'Termin terdekat'}</strong><small>${esc(first.code)} · ${esc(first.label)} · ${dt(first.due_at)}</small></div><b>${money(first.left)}</b></div>`:''}
    <div class="card bills"><h3>Daftar invoice</h3><div class="sub">Pilih nomor invoice untuk melihat jadwal dan sisa tiap termin.</div>
    ${bills.map(i=>{
      const amount=i.terms.reduce((a,t)=>a+t.paid,0);
      return `<details><summary><span>${esc(i.code)}<small>Terbit ${dt(i.issued_at)}</small></span>${chip(i.status)}<b>${money(i.total)}</b></summary>
        ${progress(i.total?100*amount/i.total:0,'green')}
        ${[...i.terms].sort((a,b)=>a.idx-b.idx).map(t=>`<div class="term"><div><b>${esc(t.label)}</b><small>${dt(t.due_at)} · ${t.paid>=t.amount?'Lunas':t.due_at && t.due_at<day?'Terlambat':'Belum lunas'}</small></div><div>Terbayar ${money(t.paid)}<small>Sisa ${money(Math.max(0,t.amount-t.paid))}</small></div></div>`).join('')}
        ${typeof BOOT!=='undefined' && BOOT?.gateway && ['partial','issued'].includes(i.status)?i.terms.filter(t=>t.amount>t.paid).map(t=>`<button class="btn gold sm" style="margin:5px" data-pay="${t.id}">${BOOT.gateway==='test'?'Simulasi Doit':'Bayar via Doit'} · ${esc(t.label)} · ${money(t.amount-t.paid)}</button>`).join(''):''}
        </details><div class="billfoot"><span>Sisa ${money(Math.max(0,i.total-amount))}</span><a class="btn ghost sm" target="_blank" rel="noopener" href="/api/invoices/${i.id}/pdf">Buka invoice PDF ↗</a></div>`;
    }).join('')||'<div class="empty">Belum ada tagihan.</div>'}</div>`;
}
function limitView(d){
  const limit=d.partner.credit_limit;
  if(!(limit>0)||d.partner.model!=='reseller')return '';
  const pct=100*d.creditUsed/limit;
  return `<div class="card credit"><div class="focusline"><div><strong>Penggunaan limit kredit</strong><small>${money(d.creditUsed)} dari ${money(limit)}</small></div><b>${pct.toLocaleString('id-ID',{maximumFractionDigits:1})}%</b></div>${progress(pct,pct>=90?'red':'green')}<a href="#/mitra/billing">Lihat tagihan →</a></div>`;
}
function cashView(rows){
  const max=Math.max(1,...rows.map(r=>Math.abs(r.cash)));
  return rows.slice().reverse().map(r=>{
    const negative=r.cash<0;
    return `<div class="cashrow">${esc(r.m)}<span><i style="${negative?'right:50%;background:#ff9185':'left:50%;background:#45d8ad'};width:${50*Math.abs(r.cash)/max}%"></i></span><b style="color:${negative?'#ffaea4':'#90e6ca'}">${negative?'−':''}${money(Math.abs(r.cash))}</b></div>`;
  }).join('');
}
