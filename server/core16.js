'use strict';
const { db, now } = require('./db');
const all = (q, ...a) => db.prepare(q).all(...a),
  one = (q, ...a) => db.prepare(q).get(...a),
  run = (q, ...a) => db.prepare(q).run(...a);
function check(ok, message = 'Periksa data', status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const read = (section) =>
  JSON.parse(
    one('SELECT body FROM ih16_versions WHERE section=? ORDER BY id DESC LIMIT 1', section)?.body ||
      '{}',
  );
const write = (section, value, uid) =>
  run(
    'INSERT INTO ih16_versions(section,body,actor,at) VALUES(?,?,?,?)',
    section,
    JSON.stringify(value),
    uid,
    now(),
  );
const str = (x, n = 300) => typeof x === 'string' && x.length <= n && !/[\x00-\x08\x0b-\x1f]/.test(x);
function failure(area, e) {
  try {
    run(
      'INSERT INTO ih16_errors(at,code,area) VALUES(?,?,?)',
      now(),
      String(e.code || e.name || 'Error').slice(0, 60),
      area,
    );
    run('DELETE FROM ih16_errors WHERE id <= (SELECT MAX(id)-250 FROM ih16_errors)');
  } catch {}
}
const enabled = (k) => read('features')[k] !== false;
const guard = (k) => check(enabled(k), 'Fitur dinonaktifkan pemilik', 403);
module.exports = { one, all, run, check, read, write, str, failure, enabled, guard };
