import { randomBytes, scryptSync, createCipheriv, createDecipheriv, createHmac, timingSafeEqual } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

function derive(password,salt) {
  if (typeof password !== 'string' || !password.isWellFormed() || password.length < 14 || password.length > 256) {
    throw Error('Cần mật khẩu 14–256 ký tự.');
  }
  return scryptSync(password,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024});
}

export function seal(value, password, purpose) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm',derive(password,salt),iv);
  cipher.setAAD(Buffer.from('ANGIDAY/1/'+purpose));
  const body = Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return Buffer.concat([salt,iv,cipher.getAuthTag(),body]);
}

export function unseal(payload, password, purpose) {
  const decipher = createDecipheriv('aes-256-gcm',derive(password,payload.subarray(0,16)),payload.subarray(16,28));
  decipher.setAAD(Buffer.from('ANGIDAY/1/'+purpose));
  decipher.setAuthTag(payload.subarray(28,44));
  const bytes = Buffer.concat([decipher.update(payload.subarray(44)),decipher.final()]);
  return JSON.parse(bytes.toString('utf8'));
}

export async function promptHidden(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('Cần Terminal riêng.');
  const sink = new Writable({write(_data,_encoding,done) { done(); }});
  const rl = createInterface({input:process.stdin,output:sink,terminal:true,historySize:0});
  rl.on('SIGINT', () => process.exit(130));
  process.stdout.write(label+' ');
  try { return await rl.question(''); }
  finally { rl.close(); process.stdout.write('\n'); }
}

export async function newPassword() {
  const password = await promptHidden('Đặt mật khẩu riêng (14–256 ký tự):');
  if (password !== await promptHidden('Nhập lại mật khẩu:')) throw Error('Mật khẩu chưa khớp.');
  return password;
}

export function base32(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, buf = 0, result = '';
  for (const byte of bytes) {
    buf = (buf << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(buf >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(buf << (5-bits)) & 31];
  return result;
}

// RFC 6238, compatible with standard authenticator apps.
export function totp(secret,step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1',secret).update(counter).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6,'0');
}

export function verifyCode(secret,input,lastStep,time=Date.now()) {
  if (typeof input !== 'string' || !/^[0-9]{6}$/.test(input)) return null;
  const now = Math.floor(time/30000);
  for (const step of [now,now-1,now+1]) {
    if (step > lastStep && timingSafeEqual(Buffer.from(input),Buffer.from(totp(secret,step)))) return step;
  }
  return null;
}

export async function unlock(dir,role) {
  if (!['owner','monitor'].includes(role)) throw Error('Vai trò không hợp lệ.');
  const path = join(dir,role+'.vault');
  const first = !existsSync(path);
  const password = first ? await newPassword() : await promptHidden('Mật khẩu quản trị:');
  const record = first ? { secret:randomBytes(20).toString('hex'), lastStep:-1 }
    : unseal(readFileSync(path),password,role);
  const secret = Buffer.from(record.secret,'hex');
  if (first) {
    console.log('Thêm ANGIDAY '+role+' vào ứng dụng xác thực trên điện thoại.');
    console.log('TOTP, SHA1, 6 chữ số, 30 giây. Khóa riêng: '+base32(secret));
    console.log('Lưu khóa ở nơi an toàn. Không gửi khóa cho người khác.');
  }
  const step = verifyCode(secret,await promptHidden('Mã 6 số từ ứng dụng:'),record.lastStep);
  if (step === null) throw Error('Mã không hợp lệ hoặc đã sử dụng.');
  const output = seal({...record,lastStep:step},password,role);
  const target = first ? path : path+'.'+randomBytes(12).toString('hex')+'.tmp';
  writeFileSync(target,output,{flag:'wx',mode:0o600,flush:true});
  if (!first) renameSync(target,path);
  console.clear();
}
