import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { privateOrigin } from './security.mjs';
import { makeServer } from './http.mjs';
import { persistentSettings } from './settings.mjs';
import { token } from './security.mjs';

import { unlock } from './vault.mjs';
process.umask(0o077);
const args = process.argv.slice(2);
if (args.length > 1 || args.some(arg => !['--admin','--monitor'].includes(arg)) || process.env.NODE_ENV === 'production') {
  console.error('Bản thử chỉ dùng trên máy cá nhân. Không hỗ trợ triển khai công khai.');
  process.exit(1);
}
const admin = args.length === 1;
const role = args.includes('--monitor') ? 'monitor' : 'owner';
if (admin && !process.stdout.isTTY) {
  console.error('Hãy bật Admin từ cửa sổ dòng lệnh riêng, không ghi mã ra tệp.');
  process.exit(1);
}
const dir = fileURLToPath(new URL('../.local/',import.meta.url));
let config;
try {
  config = persistentSettings(dir);
} catch {
  console.error('Không mở được SQLite. Kiểm tra tiến trình khác, quyền thư mục và dữ liệu cũ. Không xóa tệp gốc.');
  process.exit(1);
}
process.once('exit',config.close);
if (admin) {
  try {
    console.log('Vai trò: '+ (role === 'owner' ? 'Chủ hệ thống' : 'Giám sát'));
    await unlock(dir,role);
  } catch {
    console.error('Không mở được quản trị. Kiểm tra mật khẩu, mã mới, giờ trên điện thoại và quyền ghi.');
    process.exit(1);
  }
}
const base=process.env.ANGIDAY_ORIGIN;
if (base && !privateOrigin(base)) throw Error('Cần HTTPS, IPv4 riêng và cổng 4380.');
const tls=base ? {cert:readFileSync(process.env.ANGIDAY_CERT),key:readFileSync(process.env.ANGIDAY_KEY)} : undefined;
function start(port, adminKey) {
  const server = makeServer(config, adminKey ? {adminKey,role,placesKey:process.env.ANGIDAY_PLACES_KEY} : {tls,base});
  server.on('error', () => {
    console.error('Không thể mở cổng ' + port + '. Hãy kiểm tra ứng dụng đang chạy.');
    process.exit(1);
  });
  server.listen(port, !adminKey && base ? new URL(base).hostname : '127.0.0.1', () => {
    console.log(!adminKey && base ? base : (adminKey ? 'Admin' : 'ANGIDAY') + ' — http://127.0.0.1:' + port + '/');
    if (adminKey) console.log('Mã Admin riêng, dùng một lần trong 5 phút: ' + adminKey);
  });
}
start(4380);
if (admin) start(4381, token());
