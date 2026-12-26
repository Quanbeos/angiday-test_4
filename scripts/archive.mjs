import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { persistentSettings, menu } from '../server/settings.mjs';
import { validateState } from '../server/database.mjs';
import { newPassword, promptHidden, seal, unseal } from '../server/vault.mjs';

export function archive(dir, file, password) {
  const config = persistentSettings(dir,{existingOnly:true});
  try {
    const bytes = seal(config.db.data,password,'backup');
    writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
    const check = unseal(readFileSync(file),password,'backup');
    if (!isDeepStrictEqual(check,config.db.data)) throw Error('Sai dữ liệu.');
  } finally { config.close(); }
}

export function restore(file, target, password) {
  if (existsSync(target)) throw Error('Thư mục phải mới.');
  const initial = validateState(unseal(readFileSync(file),password,'backup'),menu);
  mkdirSync(target,{mode:0o700});
  const config = persistentSettings(target,{initial});
  config.close();
  const check = persistentSettings(target,{existingOnly:true});
  try {
    if (!isDeepStrictEqual(initial,check.db.data)) throw Error('Dữ liệu khôi phục không khớp.');
  } finally { check.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , op, file, target] = process.argv;
  const dir = fileURLToPath(new URL('../.local/',import.meta.url));
  try {
    if (op === 'backup' && file && !target) {
      archive(dir,resolve(file),await newPassword());
    } else if (op === 'restore' && file && target) {
      restore(resolve(file),resolve(target),await promptHidden('Mật khẩu bản sao:'));
    } else throw Error('Thiếu tham số.');
    console.log('Đã hoàn tất và kiểm tra lại dữ liệu.');
  } catch {
    console.error('Không hoàn tất. Kiểm tra mật khẩu, tệp, thư mục đích mới và dừng máy chủ trước khi sao lưu.');
    process.exitCode=1;
  }
}
