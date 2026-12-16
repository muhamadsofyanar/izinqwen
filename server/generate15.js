'use strict';
const xml = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
module.exports = (d, format, res) => {
  const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
  const url = base + '/api/v15/check/' + d.token;
  const letter=require('./core16').one('SELECT body FROM ih16_letters WHERE submission=?',d.id);
  const lines = [
    'Formulir #' + d.id + ' • ' + d.title,
    d.at,
    ...(letter?letter.body.split('\n'):JSON.parse(d.answers).map(([k, v]) => k + ': ' + v)),
    'Verifikasi registrasi: ' + url,
  ];
  if (format === 'docx') {
    const doc = require('./work').archive([
      {
        entry: '[Content_Types].xml',
        content:
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      },
      {
        entry: '_rels/.rels',
        content:
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      },
      {
        entry: 'word/document.xml',
        content:
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          lines
            .map(
              (s, i) =>
                '<w:p><w:r>' +
                (i ? '' : '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>') +
                '<w:t>' +
                xml(s) +
                '</w:t></w:r></w:p>',
            )
            .join('') +
          '</w:body></w:document>',
      },
    ]);
    return res.attachment('Formulir-' + d.id + '.docx').send(doc);
  }
  const PDF = require('pdfkit'),
    pdf = new PDF({ size: 'A4', margin: 54 });
  pdf.pipe(res.attachment('Formulir-' + d.id + '.pdf'));
  lines.forEach((s, i) =>
    pdf
      .fontSize(i ? 11 : 19)
      .fillColor('#163345')
      .text(s)
      .moveDown(),
  );
  if (base) {
    const qr = require('../public/vendor/qrcode')(0, 'M');
    qr.addData(url);
    qr.make();
    if (pdf.y > pdf.page.height - 190) pdf.addPage();
    const n = qr.getModuleCount(),
      w = 110 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (qr.isDark(i, j)) pdf.rect(60 + j * w, pdf.y + 6 + i * w, w + 0.02, w + 0.02).fill('black');
  }
  pdf.end();
};
