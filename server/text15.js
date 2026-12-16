'use strict';
const { db } = require('./db'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const source = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
const pattern =
  /(<(h[1-6]|p|strong|summary|small|a|span|button|li|b|em|label)\b[^>]*>)([^<>]+)(<\/\2>)/gi;
const slots = new Map();
function collect(html, replacements = {}) {
  return html.replace(pattern, (whole, start, tag, text, end) => {
    if (!text.trim() || !/[a-z]/i.test(text)) return whole;
    const id = crypto.createHash('sha256').update(whole).digest('hex').slice(0, 24);
    if (html === source) slots.set(id, text.trim());
    const value = replacements[id];
    return value
      ? start + value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') + end
      : whole;
  });
}
collect(source);
const values = () =>
  Object.fromEntries(
    db
      .prepare('SELECT * FROM v15_text')
      .all()
      .map((x) => [x.k, x.value]),
  );
exports.render = (html) => collect(html, values());
exports.list = () => {
  const v = values();
  return [...slots].map(([id, label]) => ({ id, label, value: v[id] }));
};
exports.save = (rows) => {
  if (
    !Array.isArray(rows) ||
    rows.length > slots.size ||
    !rows.every((r) => slots.has(r.id) && typeof r.value === 'string' && r.value.length <= 1500)
  )
    throw Object.assign(Error('Periksa teks, maksimum 1500 karakter'), { status: 400 });
  db.transaction(() => {
    for (const { id, value } of rows) {
      if (!value.trim()) db.prepare('DELETE FROM v15_text WHERE k=?').run(id);
      else db.prepare('INSERT OR REPLACE INTO v15_text VALUES(?,?)').run(id, value.trim());
    }
  })();
};
