'use strict';
function focus10(tasks, day, f) {
  const end = new Date(day + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate()+6);
  const last = end.toISOString().slice(0,10);
  const base = tasks.filter(t => (!f.pic || String(t.assignee)===f.pic)
    && (!f.priority || f.priority===t.priority)
    && f.query.trim().toLowerCase().split(/\s+/).every(term=>[t.title,t.pic,t.code].join(' ').toLowerCase().includes(term)));
  const active = base.filter(t => t.status!=='Selesai');
  return {Semua:base, Aktif:active, Mendesak:active.filter(t=>t.priority==='Mendesak'), Terlambat:active.filter(t=>t.due&&t.due<day),
    'Hari ini':active.filter(t=>t.due===day),
    '7 hari':active.filter(t=>t.due>=day && t.due<=last),
    Selesai:base.filter(t=>t.status==='Selesai')};
}
function report10(rows) {
  function cell(x) {
    let s=String(x??'').replace(/[\r\n\t]/g,' ');
    if (/^\s*[=+@-]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  return '\uFEFF'+[['Tugas','PIC','Pesanan','Prioritas','Tenggat','Status','Subtugas selesai','Total subtugas'],
    ...rows.map(t=>[t.title,t.pic,t.code,t.priority,t.due,t.status,t.steps.filter(s=>s.done).length,t.steps.length])]
    .map(row=>row.map(cell).join(',')).join('\r\n');
}
if(typeof module!=='undefined') module.exports={focus10,report10};
