'use strict';
/**
 * Lapisan kompatibilitas database.
 * Memakai SQLite bawaan Node (node:sqlite) bila tersedia — tanpa kompilasi native.
 * Menyediakan API gaya better-sqlite3: prepare/run/get/all, exec, pragma, transaction (bersarang).
 */
function norm(args) {
  return args.map(v => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'bigint') return Number(v);
    if (typeof v === 'number' && !Number.isFinite(v)) return null;
    return v;
  });
}

function wrap(raw) {
  const api = {
    _depth: 0,
    exec(sql) { raw.exec(sql); return api; },
    pragma(s) { try { raw.exec('PRAGMA ' + s); } catch (_) {} return api; },
    prepare(sql) {
      const st = raw.prepare(sql);
      return {
        run(...a) {
          const r = st.run(...norm(a));
          return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
        },
        get(...a) { return st.get(...norm(a)); },
        all(...a) { return st.all(...norm(a)); }
      };
    },
    transaction(fn) {
      return function (...a) {
        const nested = api._depth > 0;
        const sp = 'sp_' + api._depth + '_' + Math.random().toString(36).slice(2, 8);
        raw.exec(nested ? 'SAVEPOINT ' + sp : 'BEGIN');
        api._depth++;
        try {
          const out = fn.apply(this, a);
          raw.exec(nested ? 'RELEASE ' + sp : 'COMMIT');
          return out;
        } catch (e) {
          try {
            raw.exec(nested ? 'ROLLBACK TO ' + sp : 'ROLLBACK');
            if (nested) raw.exec('RELEASE ' + sp);
          } catch (_) {}
          throw e;
        } finally {
          api._depth--;
        }
      };
    },
    close() { raw.close(); }
  };
  return api;
}

module.exports = function open(file) {
  try {
    const { DatabaseSync } = require('node:sqlite');
    return wrap(new DatabaseSync(file));
  } catch (e) {
    throw e;
  }
};