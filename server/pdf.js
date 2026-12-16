'use strict';
const PDFDocument = require('pdfkit');
const { db, getSetting } = require('./db');
const { rupiah } = require('./lib');

const INK = '#101828', GOLD = '#B99A60', MUTED = '#667085', LINE = '#E4E7EC', SOFT = '#F9FAFB';

function header(doc, title, subtitle, blue=false) {
  const brand = getSetting('brand_name', 'Praktisi Izin Hukum');
  doc.rect(0, 0, doc.page.width, 96).fill(blue?'#284BC4':'#142B49');
  doc.image(require('path').join(__dirname,'logo.png'), 308, 10, {width:60});
  doc.fillColor('#E6C98F').font('Helvetica-Bold').fontSize(15).text(brand, 48, 19);
  doc.fillColor('#D5DFED').font('Helvetica').fontSize(8.5)
    .text('Konsultasi & Asistensi Legalitas', 48, 40)
    .text(getSetting('brand_address', ''), 48, 54, {width:321})
    .text('WhatsApp  +' + getSetting('brand_phone'), 48, 77);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(15).text(title, 380, 32, { width: 170, align: 'right' });
  if (subtitle) doc.fillColor('#E6C98F').font('Helvetica').fontSize(9).text(subtitle, 380, 54, { width: 170, align: 'right' });
  doc.fillColor(INK);
  doc.moveTo(48, 110).lineTo(547, 110).lineWidth(2).strokeColor(GOLD).stroke();
  doc.y = 128;
}
function footer(doc) {
  const y = doc.page.height - 70;
  doc.moveTo(48, y).lineTo(547, y).lineWidth(0.5).strokeColor(LINE).stroke();
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED)
    .text('Praktisi Izin Hukum adalah penyedia jasa administrasi, pemasaran, koordinasi, dan pendampingan. Tindakan yang menjadi kewenangan notaris tetap dilakukan oleh notaris independen.', 48, y + 8, { width: 400 })
    .text(`Dicetak ${new Date().toLocaleString('id-ID')}`, 400, y + 8, { width: 147, align: 'right' });
}
function kv(doc, pairs, x, y, w) {
  let yy = y;
  for (const [k, v] of pairs) {
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(k, x, yy, { width: 90 });
    doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text(String(v ?? '-'), x + 92, yy, { width: w - 92 });
    yy += 15;
  }
  return yy;
}
function table(doc, cols, rows, startY) {
  let y = startY;
  doc.rect(48, y, 499, 22).fill('#142B49');
  let x = 54;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF');
  for (const c of cols) { doc.text(c.label, x, y + 7, { width: c.w - 12, align: c.align || 'left' }); x += c.w; }
  y += 22;
  rows.forEach((r, i) => {
    if (y > doc.page.height - 130) { doc.addPage(); y = 60; }
    if (i % 2 === 0) doc.rect(48, y, 499, 20).fill(SOFT);
    x = 54;
    doc.font('Helvetica').fontSize(8.5).fillColor(INK);
    for (const c of cols) { doc.text(String(r[c.key] ?? ''), x, y + 6, { width: c.w - 12, align: c.align || 'left' }); x += c.w; }
    y += 20;
  });
  doc.moveTo(48, y).lineTo(547, y).lineWidth(0.5).strokeColor(LINE).stroke();
  return y + 10;
}
function base() {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  doc.font('Helvetica');
  return doc;
}

function invoicePDF(inv,blue=false) {
  const doc = base();
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(inv.order_id);
  const client = db.prepare('SELECT * FROM clients WHERE id=?').get(inv.client_id);
  const partner = inv.partner_id ? db.prepare('SELECT * FROM partners WHERE id=?').get(inv.partner_id) : null;
  const items = db.prepare('SELECT * FROM items WHERE order_id=?').all(inv.order_id);
  const terms = db.prepare('SELECT * FROM terms WHERE invoice_id=? ORDER BY idx').all(inv.id);
  header(doc, 'INVOICE', inv.code,blue);
  const billTo = inv.audience === 'mitra' && partner ? partner : client;
  kv(doc, [['Ditujukan', billTo?.name], ['Telepon', billTo?.phone], ['Alamat', billTo?.address || '-'], ['No. Pesanan', order?.code]], 48, 130, 250);
  kv(doc, [['Tanggal terbit', inv.issued_at], ['Jatuh tempo', inv.due_at], ['Status', inv.status.toUpperCase()], ['Mode pajak', inv.tax_mode]], 320, 130, 227);
  let y = 210;
  y = table(doc, [
    { key: 'no', label: '#', w: 28 },
    { key: 'name', label: 'Uraian Layanan', w: 291 },
    { key: 'price', label: 'Nilai', w: 180, align: 'right' }
  ], items.map((it, i) => ({ no: i + 1, name: it.name, price: rupiah(it.price) })), y);
  const tot = [['Dasar pengenaan (DPP)', rupiah(inv.subtotal)]];
  if (inv.tax > 0) tot.push([`PPN (${(inv.tax_rate * 100).toFixed(0)}%)`, rupiah(inv.tax)]);
  tot.push(['TOTAL TAGIHAN', rupiah(inv.total)]);
  let ty = y + 6;
  for (const [k, v] of tot) {
    const bold = k.startsWith('TOTAL');
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 11 : 9).fillColor(bold ? INK : MUTED).text(k, 330, ty, { width: 130 });
    doc.font('Helvetica-Bold').fontSize(bold ? 11 : 9).fillColor(bold ? GOLD : INK).text(v, 460, ty, { width: 87, align: 'right' });
    ty += bold ? 20 : 15;
  }
  let yy = Math.max(ty + 12, y + 70);
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text('Jadwal Termin', 48, yy); yy += 16;
  yy = table(doc, [
    { key: 'label', label: 'Termin', w: 180 },
    { key: 'due', label: 'Jatuh Tempo', w: 110 },
    { key: 'amount', label: 'Nilai', w: 105, align: 'right' },
    { key: 'paid', label: 'Terbayar', w: 104, align: 'right' }
  ], terms.map(t => ({ label: t.label, due: t.due_at, amount: rupiah(t.amount), paid: rupiah(t.paid) })), yy);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text('Instruksi Pembayaran', 48, yy + 6);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED)
    .text('SIMULASI LOKAL - Jangan melakukan transfer dana.', 48, yy + 21)
    .text('Gunakan bukti pembayaran simulasi untuk pengujian portal.', 48, yy + 34);
  if (inv.tax_mode === 'NON_PKP') doc.font('Helvetica-Oblique').fontSize(7.5).fillColor(MUTED).text('Tidak dipungut PPN.', 48, yy + 50);
  footer(doc);
  return doc;
}

function receiptPDF(payment) {
  const doc = base();
  const payer = payment.client_id ? db.prepare('SELECT * FROM clients WHERE id=?').get(payment.client_id) : db.prepare('SELECT * FROM partners WHERE id=?').get(payment.partner_id);
  const allocs = db.prepare(`SELECT a.amount, t.label, i.code FROM allocations a JOIN terms t ON t.id=a.term_id JOIN invoices i ON i.id=t.invoice_id WHERE a.payment_id=?`).all(payment.id);
  header(doc, 'KUITANSI', 'RCT/' + payment.code.split('/').slice(-2).join('/'));
  kv(doc, [['Telah terima dari', payer?.name], ['Nomor pembayaran', payment.code], ['Metode', payment.method], ['Rekening tujuan', payment.account]], 48, 130, 300);
  kv(doc, [['Tanggal terima', payment.paid_at], ['Status', payment.status === 'verified' ? 'TERVERIFIKASI' : payment.status.toUpperCase()]], 370, 130, 177);
  doc.rect(48, 205, 499, 54).fill('#142B49');
  doc.font('Helvetica').fontSize(9).fillColor('#D5DFED').text('JUMLAH DITERIMA', 62, 218);
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#E6C98F').text(rupiah(payment.amount), 62, 232);
  let y = table(doc, [
    { key: 'code', label: 'Invoice', w: 160 },
    { key: 'label', label: 'Termin', w: 200 },
    { key: 'amount', label: 'Dialokasikan', w: 139, align: 'right' }
  ], allocs.map(a => ({ code: a.code, label: a.label, amount: rupiah(a.amount) })), 280);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(payment.note || '', 48, y + 6, { width: 380 });
  doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text('Hormat kami,', 400, y + 30);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(GOLD).text(getSetting('brand_name', 'Praktisi Izin Hukum'), 400, y + 62);
  if (payment.amount > 5000000) doc.font('Helvetica-Oblique').fontSize(7.5).fillColor(MUTED).text('Dokumen ini memerlukan bea meterai sesuai ketentuan yang berlaku.', 48, y + 62, { width: 300 });
  footer(doc);
  return doc;
}

function reportPDF(title, subtitle, cols, rows, summary) {
  const doc = base();
  header(doc, 'LAPORAN', title);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(INK).text(title, 48, 130);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(subtitle, 48, 150);
  let y = 176;
  if (summary?.length) {
    const w = 499 / summary.length;
    summary.forEach((s, i) => {
      doc.rect(48 + i * w, y, w - 8, 46).fillAndStroke(SOFT, LINE);
      doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(s.label, 56 + i * w, y + 8, { width: w - 24 });
      doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(s.value, 56 + i * w, y + 22, { width: w - 24 });
    });
    y += 62;
  }
  table(doc, cols, rows, y);
  footer(doc);
  return doc;
}

function imageToPDF(imgPath, title) {
  const doc = base();
  header(doc, 'NORMALISASI BERKAS', title);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Berkas gambar dinormalisasi menjadi PDF sesuai kebijakan dokumen.', 48, 130);
  try { doc.image(imgPath, 48, 155, { fit: [499, 560] }); } catch { doc.text('Pratinjau tidak tersedia.', 48, 160); }
  footer(doc);
  return doc;
}

module.exports = { invoicePDF, receiptPDF, reportPDF, imageToPDF };