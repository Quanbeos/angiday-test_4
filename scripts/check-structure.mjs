import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const expected = {
  "": [
    ".gitignore",
    "README.md",
    "package.json",
    "start.cmd"
  ],
  "data": [
    "menu.json",
    "sources.json",
    "rules.json"
  ],
  "docs": [
    "Inter-OFL.txt",
    "Nunito-OFL.txt",
    "architecture.md",
    "security.md",
    "verification.md"
  ],
  "scripts": [
    "archive.mjs",
    "check-structure.mjs"
  ],
  "server": [
    "database.mjs", "legacy.mjs", "access.mjs", "vault.mjs",
    "places.mjs",
    "http.mjs",
    "main.mjs",
    "security.mjs",
    "settings.mjs",
    "store.mjs"
  ],
  "server/rooms": [
    "battle.mjs",
    "couple.mjs",
    "service.mjs",
    "vote.mjs"
  ],
  "shared": [
    "maps.mjs",
    "catalog.mjs",
    "explore.mjs",
    "rules.mjs"
  ],
  "tests": [
    "foundation.test.mjs",
    "expanded.test.mjs",
    "catalog.test.mjs",
    "http.test.mjs",
    "release.test.mjs",
    "rooms.test.mjs",
    "security.test.mjs",
    "ui.test.mjs"
  ],
  "vendor/qr": [
    "LICENSE",
    "MIT.txt",
    "QR8bitByte.js",
    "QRBitBuffer.js",
    "QRErrorCorrectLevel.js",
    "QRMaskPattern.js",
    "QRMath.js",
    "QRMode.js",
    "QRPolynomial.js",
    "QRRSBlock.js",
    "QRUtil.js",
    "index.js",
    "package.json"
  ],
  "web/admin": [
    "app.mjs",
    "index.html"
  ],
  "web/assets": [
    "attack.mp3",
    "block.mp3",
    "break.mp3",
    "claw.mp3",
    "confirm.mp3",
    "dish0.webp",
    "dish1.webp",
    "dish10.webp",
    "dish11.webp",
    "dish12.webp",
    "dish13.webp",
    "dish14.webp",
    "dish15.webp",
    "dish16.webp",
    "dish17.webp",
    "dish18.webp",
    "dish19.webp",
    "dish2.webp",
    "dish20.webp",
    "dish21.webp",
    "dish22.webp",
    "dish23.webp",
    "dish24.webp",
    "dish25.webp",
    "dish26.webp",
    "dish27.webp",
    "dish28.webp",
    "dish29.webp",
    "dish3.webp",
    "dish4.webp",
    "dish5.webp",
    "dish6.webp",
    "dish7.webp",
    "dish8.webp",
    "dish9.webp",
    "enter.mp3",
    "fail.mp3",
    "fox.webp",
    "gift.mp3",
    "guide.mp3",
    "heart.mp3",
    "hero.webp",
    "hit.mp3",
    "inter-bold.ttf",
    "inter.ttf",
    "mode0.webp",
    "mode1.webp",
    "mode2.webp",
    "mode3.webp",
    "nunito.ttf",
    "on.mp3",
    "open.mp3",
    "ready.mp3",
    "save.mp3",
    "tap.mp3",
    "tick.mp3",
    "vote.mp3",
    "warning.mp3",
    "warrior0.webp",
    "warrior1.webp",
    "warrior10.webp",
    "warrior11.webp",
    "warrior12.webp",
    "warrior13.webp",
    "warrior14.webp",
    "warrior15.webp",
    "warrior16.webp",
    "warrior17.webp",
    "warrior18.webp",
    "warrior19.webp",
    "warrior2.webp",
    "warrior20.webp",
    "warrior21.webp",
    "warrior22.webp",
    "warrior23.webp",
    "warrior24.webp",
    "warrior25.webp",
    "warrior26.webp",
    "warrior27.webp",
    "warrior28.webp",
    "warrior29.webp",
    "warrior3.webp",
    "warrior4.webp",
    "warrior5.webp",
    "warrior6.webp",
    "warrior7.webp",
    "warrior8.webp",
    "warrior9.webp",
    "win.mp3"
  ],
  "web/common": [
    "api.mjs",
    "styles.css",
    "ui.mjs"
  ],
  "web/player": [
    "app.mjs",
    "index.html",
    "filters.mjs",
    "menu.css",
    "media.mjs",
    "recipes.mjs",
    "room.mjs",
    "solo.mjs",
    "views.mjs"
  ]
};
const names = new Set(Object.entries(expected).flatMap(([dir, files]) => files.map(f => join(root, dir, f))));
const skip = new Set(['.git', 'node_modules', '.local', 'coverage', '.DS_Store']);
function walk(dir) {
  for (const f of readdirSync(dir)) {
    if (skip.has(f)) continue;
    const path = join(dir, f);
    const stat = lstatSync(path);
    assert(!stat.isSymbolicLink(), 'Liên kết ngoài danh sách: ' + f);
    if (stat.isDirectory()) { walk(path); continue; }
    assert(names.has(path), 'Tệp ngoài danh sách: ' + relative(root, path));
  }
}
walk(root);
for (const path of names) {
  if (/\.(webp|ttf|mp3)$/.test(path)) {
    assert(readFileSync(path).length > 300,'Tài nguyên trống: '+path);
    continue;
  }
  const source = readFileSync(path, 'utf8');
  assert(source.trim(), 'Tệp trống: ' + path);
  if (path.endsWith('.json')) JSON.parse(source);
  if (!/\.m?js$/.test(path)) continue;
  execFileSync(process.execPath, ['--check', path]);
  const browser = /^(web|shared)\//.test(relative(root, path).replaceAll('\\', '/'));
  for (const [, id] of source.matchAll(/(?:from\s+|import\s*)['"]([^'"]+)['"]/g)) {
    if (!browser && id.startsWith('node:')) continue;
    const dest = resolve(dirname(path), id);
    assert(names.has(dest), 'Thiếu module: ' + id);
    if (browser) assert(/^(web|shared)\//.test(relative(root, dest).replaceAll('\\', '/')), 'Import sai lớp: ' + id);
  }
  if (browser) assert(!/\b(innerHTML|outerHTML|eval|insertAdjacentHTML)\b/.test(source));
}
console.log('Đã kiểm tra cấu trúc, cú pháp và import của ' + names.size + ' tệp.');
