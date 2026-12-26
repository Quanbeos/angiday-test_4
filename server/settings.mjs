import { openDatabase } from './database.mjs';
import { readFileSync } from 'node:fs';
import { validateMenu } from '../shared/catalog.mjs';
import { validRules } from '../shared/rules.mjs';
import { requireThat } from './security.mjs';
import { store } from './store.mjs';

const load = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
export const menu = validateMenu(load('menu'));

export function settings(file,now) {
  const db=store(menu,load('rules'),file,now);
  const view = () => ({ rules: {...db.data.rules}, revision:db.data.revision, canUndo:Boolean(db.data.previous) });
  function record(d, op) {
    d.revision++;
    d.audit.unshift({ at: now?.() ?? Date.now(), op, revision: d.revision });
    d.audit.splice(200);
  }
  return {
    db, view,
    save(next, base) {
      requireThat(base === db.data.revision, 409, 'Đã có bản mới. Hãy tải lại cấu hình.');
      requireThat(validRules(next), 400, 'Luật chơi ngoài phạm vi cho phép.');
      db.mutate(d => {
        d.previous = d.rules;
        d.rules = { ...next };
        record(d, 'rules.save');
      });
      return view();
    },
    undo(base) {
      requireThat(db.data.previous && base===db.data.revision,409,'Không thể khôi phục phiên bản này.');
      db.mutate(d => {
        d.rules = d.previous;
        delete d.previous;
        record(d, 'rules.undo');
      });
      return view();
    }
  };
}

export function persistentSettings(dir, options = {}) {
  const repository = openDatabase(dir, options.initial ?? settings().db.data, menu, options);
  return { ...settings(repository), close: repository.close };
}
