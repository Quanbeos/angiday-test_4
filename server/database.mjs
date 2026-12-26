import { DatabaseSync } from 'node:sqlite';
import { writeFileSync, existsSync, mkdirSync, readFileSync, lstatSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { validRules } from '../shared/rules.mjs';
import { validateMenu } from '../shared/catalog.mjs';
import { requireThat } from './security.mjs';

// SQL identifiers are compile-time constants. No identifiers come from clients.
const groups = ['users','clubs','entries','inbox','extras','hidden','ledger','audit'];
const withId = new Set(['users','clubs','entries','inbox','extras']);
const keyOf = (table, item, index) => withId.has(table) ? item.id : table === 'hidden' ? item : String(index);
const ensure = condition => {
  if (!condition) throw Error('Dữ liệu không hợp lệ. Giữ nguyên bản gốc và kiểm tra bản sao.');
};

export function validateState(state, base) {
  ensure(state?.format === 1 && validRules(state.rules));
  ensure(Number.isSafeInteger(state.revision) && state.revision > 0);
  ensure(Number.isSafeInteger(state.adminRevision) && state.adminRevision >= 0);
  ensure(typeof state.title === 'string' && typeof state.tips === 'boolean');
  for (const table of groups) {
    ensure(Array.isArray(state[table]));
    const keys = state[table].map((row,i) => keyOf(table,row,i));
    ensure(keys.every(k => typeof k === 'string' && k.length > 0) && new Set(keys).size === keys.length);
  }
  const menu = validateMenu([...base,...state.extras]);
  const dishes = new Set(menu.map(d => d.id));
  ensure(state.hidden.length < dishes.size && state.hidden.every(id => dishes.has(id)));
  const users = new Set(state.users.map(u => u.id));
  const names = new Set();
  for (const u of state.users) {
    ensure(typeof u.name === 'string' && !names.has(u.name.toLowerCase()));
    names.add(u.name.toLowerCase());
    ensure(typeof u.hash === 'string' && Buffer.from(u.hash,'base64').length === 64);
    ensure(typeof u.salt === 'string' && u.salt.length === 43);
    ensure(['log','fav','avoid','inventory'].every(k => Array.isArray(u[k])));
    ensure(['xp','coins','wins'].every(k => Number.isSafeInteger(u[k]) && u[k] >= 0));
  }
  for (const c of state.clubs) {
    ensure(Array.isArray(c.members) && c.members.length > 0 && c.members.every(id => users.has(id)));
    ensure(new Set(c.members).size === c.members.length);
  }
  ensure(state.inbox.every(t => users.has(t.by)));
  ensure(state.entries.every(e => !e.url || (typeof e.url === 'string' && new URL(e.url).protocol === 'https:')));
  return state;
}

function schema(db) {
  db.exec(`CREATE TABLE config (
    id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))
  ) STRICT;`);
  for (const name of groups) {
    db.exec(`CREATE TABLE ${name} (
      id TEXT PRIMARY KEY, position INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))
    ) STRICT`);
  }
  db.exec(`CREATE UNIQUE INDEX user_names ON users(lower(json_extract(payload,'$.name')));
    CREATE TABLE members (
      club TEXT REFERENCES clubs(id) ON DELETE CASCADE,
      account TEXT REFERENCES users(id), PRIMARY KEY(club,account)
    ) STRICT;
    PRAGMA user_version=1;`);
}

function load(db) {
  const meta = db.prepare('SELECT * FROM config WHERE id=1').get();
  ensure(meta);
  const state = JSON.parse(meta.payload);
  for (const table of groups) {
    state[table] = db.prepare('SELECT * FROM '+table+' ORDER BY position').all().map((row,i) => {
      const item = JSON.parse(row.payload);
      ensure(row.position === i && row.id === keyOf(table,item,i));
      return item;
    });
  }
  const members = db.prepare('SELECT account FROM members WHERE club=? ORDER BY account');
  for (const c of state.clubs) {
    ensure(isDeepStrictEqual(members.all(c.id).map(r => r.account), [...c.members].sort()));
  }
  return { state, generation: meta.generation };
}

function persist(db, before, after, version) {
  const config = { ...after };
  for (const name of groups) {
    delete config[name];
    const old = new Map((before?.[name] || []).map((row,i) => [keyOf(name,row,i), {row,i}]));
    const put = db.prepare(`INSERT INTO ${name} VALUES(?,?,?)
      ON CONFLICT(id) DO UPDATE SET position=excluded.position, payload=excluded.payload`);
    after[name].forEach((row,i) => {
      const id = keyOf(name,row,i);
      const last = old.get(id);
      old.delete(id);
      if (last?.i === i && isDeepStrictEqual(last.row,row)) return;
      put.run(id,i,JSON.stringify(row));
      if (name === 'clubs') {
        db.prepare('DELETE FROM members WHERE club=?').run(id);
        const add = db.prepare('INSERT INTO members VALUES(?,?)');
        for (const user of row.members) add.run(id,user);
      }
    });
    for (const key of old.keys()) db.prepare('DELETE FROM '+name+' WHERE id=?').run(key);
  }
  if (!before) db.prepare('INSERT INTO config VALUES(1,1,?)').run(JSON.stringify(config));
  else {
    const result = db.prepare('UPDATE config SET generation=generation+1,payload=? WHERE id=1 AND generation=?')
      .run(JSON.stringify(config),version);
    requireThat(result.changes === 1,409,'Phiên bản lưu trữ đã thay đổi.');
  }
}

export function openDatabase(dir, initial, base, { existingOnly = false } = {}) {
  mkdirSync(dir, { recursive:true, mode:0o700 });
  ensure(lstatSync(dir).isDirectory());
  const path = join(dir,'angiday.sqlite');
  const legacy = join(dir,'angiday.json');
  const marker = join(dir,'sqlite.initialized');
  const fresh = !existsSync(path);
  if (fresh && existsSync(marker)) throw Error('Thiếu SQLite sau khi chuyển đổi. Cần khôi phục bản sao.');
  if (existingOnly && fresh) throw Error('Không tìm thấy angiday.sqlite.');
  if (fresh) {
    if (existsSync(legacy)) {
      ensure(lstatSync(legacy).isFile());
      initial = JSON.parse(readFileSync(legacy,'utf8'));
      initial.adminRevision ??= 0;
    }
    validateState(initial,base);
    closeSync(openSync(path,'wx',0o600));
  }
  ensure(lstatSync(path).isFile());
  const db = new DatabaseSync(path, {allowExtension:false});
  function transaction(fn) {
    db.exec('BEGIN EXCLUSIVE');
    try {
      const value = fn();
      db.exec('COMMIT');
      return value;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA locking_mode=EXCLUSIVE; PRAGMA busy_timeout=500;');
    const current = transaction(() => {
      if (fresh) {
        schema(db);
        persist(db,null,initial,0);
      }
      ensure(db.prepare('PRAGMA user_version').get().user_version === 1);
      ensure(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok');
      ensure(db.prepare('PRAGMA foreign_key_check').all().length === 0);
      const loaded = load(db);
      validateState(loaded.state,base);
      if (fresh) ensure(isDeepStrictEqual(loaded.state,initial));
      return loaded;
    });
    if (!existsSync(marker)) {
      writeFileSync(marker,'ANGIDAY 0.4.0\n',{flag:'wx',mode:0o600,flush:true});
    }
    return {
      initial: current.state,
      save(next) {
        transaction(() => persist(db,current.state,next,current.generation));
        current.state = next;
        current.generation++;
      },
      close: () => db.close()
    };
  } catch (err) {
    db.close();
    throw err;
  }
}
