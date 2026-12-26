import { randomUUID } from 'node:crypto';
import { fsyncSync, rmSync, closeSync, openSync, readFileSync, writeFileSync, existsSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Compatibility adapter for the original JSON regression suite.
// The application entry point always uses SQLite.
export function legacyFile(file) {
  return {
    initial: existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : undefined,
    save(next) {
      mkdirSync(dirname(file),{recursive:true,mode:0o700});
      const staging = file + '.' + randomUUID() + '.tmp';
      const descriptor = openSync(staging, 'wx', 0o600);
      try {
        try {
          writeFileSync(descriptor, JSON.stringify(next));
          fsyncSync(descriptor);
        } finally {
          closeSync(descriptor);
        }
        renameSync(staging, file);
      } catch (error) {
        rmSync(staging, { force: true });
        throw error;
      }
    }
  };
}
