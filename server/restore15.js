'use strict';
// Offline only. Never overwrite existing storage.
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { DatabaseSync } = require('node:sqlite');
function restore(source, target) {
  const root = fs.realpathSync(source),
    out = path.resolve(target);
  if (fs.existsSync(out) || out.startsWith(root + path.sep))
    throw Error('Gunakan tujuan baru di luar cadangan');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'SHA256.json'), 'utf8'));
  if (!manifest['data/izinhukum.db']) throw Error('Manifest tidak lengkap');
  const tmp = fs.mkdtempSync(out + '-staging-');
  try {
    for (const dir of ['data', 'storage', 'backups']) fs.mkdirSync(path.join(tmp, dir), { mode: 0o700 });
    for (const [name, digest] of Object.entries(manifest)) {
      if (
        !/^(data\/(izinhukum\.db|integrations\.key)|storage\/.+)$/.test(name) ||
        name.split('/').includes('..') ||
        name.includes('\\')
      )
        throw Error('Nama file tidak valid');
      const file = path.join(root, name),
        dest = path.join(tmp, name);
      if (fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) throw Error(name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file, dest, fs.constants.COPYFILE_EXCL);
      const h = crypto.createHash('sha256'),
        buf = Buffer.alloc(65536),
        fd = fs.openSync(dest, 'r');
      try {
        let n;
        while ((n = fs.readSync(fd, buf))) h.update(buf.subarray(0, n));
      } finally {
        fs.closeSync(fd);
      }
      if (h.digest('hex') !== digest) throw Error('Checksum salah ' + name);
    }
    const db = new DatabaseSync(path.join(tmp, 'data/izinhukum.db'));
    try {
      if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
        throw Error('Database rusak');
      db.exec('DELETE FROM sessions;');
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='recovery9'").get())
        db.exec('DELETE FROM recovery9');
      if (
        db.prepare("SELECT 1 FROM sqlite_master WHERE name='channels'").get() &&
        db.prepare('SELECT 1 FROM channels').get() &&
        !manifest['data/integrations.key']
      )
        throw Error('Kunci integrasi tidak tersedia');
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='v15_codes'").get())
        db.exec('DELETE FROM v15_codes');
      if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='ih16_queue'").get()){
        db.exec("UPDATE ih16_queue SET state='failed' WHERE state IN ('queued','sending','retry'); DELETE FROM channels WHERE name LIKE 'setup-%'");
      }
    } finally {
      db.close();
    }
    fs.renameSync(tmp, out);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
}
module.exports = restore;
if (require.main === module) restore(process.argv[2], process.argv[3]);
// Opt-in initial recovery for a new empty volume. No replacement of live files.
module.exports.bootstrap = function bootstrap(source, data, storage) {
  const a = path.resolve(data),
    b = path.resolve(storage),
    root = path.dirname(a);
  if (path.dirname(b) !== root || a === b)
    throw Error('Gunakan folder data dan storage yang terpisah pada satu volume');
  const marker = path.join(root, '.restore-v15');
  if (fs.existsSync(marker)) {
    if (
      fs.readFileSync(marker, 'utf8') === source &&
      fs.existsSync(path.join(a, 'izinhukum.db')) &&
      fs.existsSync(b)
    )
      return;
    throw Error('Periksa status pemulihan sebelum startup');
  }
  for (const dir of [a, b])
    if (fs.existsSync(dir) && (fs.lstatSync(dir).isSymbolicLink() || fs.readdirSync(dir).length))
      throw Error('Restore hanya pada volume baru yang kosong');
  const tmp = path.join(root, '.v15-stage');
  restore(source, tmp);
  fs.writeFileSync(marker, 'pending', { flag: 'wx' });
  for (const [dir, dest] of [
    ['storage', b],
    ['data', a],
  ]) {
    if (fs.existsSync(dest)) fs.rmdirSync(dest);
    fs.renameSync(path.join(tmp, dir), dest);
  }
  fs.rmdirSync(path.join(tmp, 'backups'));
  fs.rmdirSync(tmp);
  fs.writeFileSync(marker, source);
};
