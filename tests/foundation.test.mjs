import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { persistentSettings, settings } from '../server/settings.mjs';
import { base32, totp, verifyCode, seal, unseal } from '../server/vault.mjs';
import { archive, restore } from '../scripts/archive.mjs';
import { checkRole } from '../server/access.mjs';
import { makeServer } from '../server/http.mjs';
import { privateOrigin, token } from '../server/security.mjs';

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(),'angiday4-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  return root;
}

async function populate(db) {
  let key;
  const password = token();
  await db.account({op:'register',name:'Hà Nội',password},'',k => key=k);
  for (const op of [{op:'club',title:'Ăn trưa'},{op:'fav',id:'pho-bo'},{op:'help',text:'Xin chào'}]) {
    await db.account(op,key,()=>{});
  }
  db.admin({op:'vip',id:db.actor(key),days:7});
  return password;
}

test('Chuyển dữ liệu 0.3.1, giữ tệp JSON, ưu tiên SQLite khi mở lại',async t=>{
  const dir=workspace(t);
  const legacy=settings();
  const password=await populate(legacy.db);
  const file=join(dir,'angiday.json');
  const source=JSON.stringify(legacy.db.data);
  writeFileSync(file,source);
  const cfg=persistentSettings(dir);
  assert.deepEqual(cfg.db.data,JSON.parse(source));
  cfg.save({...cfg.view().rules,seconds:10},1);
  cfg.close();
  assert.equal(readFileSync(file,'utf8'),source);
  const next=persistentSettings(dir);
  assert.equal(next.view().rules.seconds,10);
  assert.equal(next.db.data.audit[0].op,'rules.save');
  const me=await next.db.account({op:'login',name:'Hà Nội',password},'',()=>{});
  assert.equal(me.user.vip,true);
  assert.equal(me.clubs.length,1);
  next.close();
});

test('Chặn dữ liệu hội tham chiếu tài khoản không tồn tại trước khi nhập',t=>{
  const dir=workspace(t);
  const data=settings().db.data;
  data.clubs.push({id:'club',members:['missing']});
  writeFileSync(join(dir,'angiday.json'),JSON.stringify(data));
  assert.throws(()=>persistentSettings(dir));
  assert.ok(!existsSync(join(dir,'angiday.sqlite')));
});

test('Từ chối ghi chồng bằng kết nối thứ hai',t=>{
  const dir=workspace(t);
  const first=persistentSettings(dir);
  assert.throws(()=>persistentSettings(dir),/locked|busy/i);
  first.close();
  persistentSettings(dir).close();
});

test('Giao dịch lỗi khóa ngoại hoàn tác toàn bộ, kể cả dữ liệu trước lỗi',async t=>{
  const dir=workspace(t);
  const cfg=persistentSettings(dir);
  await populate(cfg.db);
  const original=structuredClone(cfg.db.data);
  assert.throws(()=>cfg.db.mutate(d=>{
    d.users[0].coins=999;
    d.clubs[0].members.push('missing');
  }),/FOREIGN KEY/);
  assert.deepEqual(cfg.db.data,original);
  cfg.close();
  const reopened=persistentSettings(dir);
  assert.deepEqual(reopened.db.data,JSON.parse(JSON.stringify(original)));
  reopened.close();
});

test('Không hạ cấp hoặc khởi tạo đè khi gặp phiên bản SQLite lạ',t=>{
  const dir=workspace(t);
  persistentSettings(dir).close();
  const raw=new DatabaseSync(join(dir,'angiday.sqlite'));
  raw.exec('PRAGMA user_version=99');
  raw.close();
  assert.throws(()=>persistentSettings(dir));
});

test('Kiểm tra TOTP theo vector RFC 6238 và chặn dùng lại',()=>{
  const secret=Buffer.from('12345678901234567890');
  assert.equal(base32(secret),'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(totp(secret,1),'287082');
  assert.equal(verifyCode(secret,'287082',-1,59000),1);
  assert.equal(verifyCode(secret,'287082',1,59000),null);
  assert.equal(verifyCode(secret,'287082',-1,120000),null);
  assert.equal(verifyCode(secret,'abc',-1,59000),null);
});

test('Không thể đổi vai trò tệp xác thực, sai mật khẩu hoặc sửa nội dung',()=>{
  const pass=token();
  const content=seal({secret:token()},pass,'monitor');
  assert.throws(()=>unseal(content,pass,'owner'));
  assert.throws(()=>unseal(content,token(),'monitor'));
  content[content.length-1]^=1;
  assert.throws(()=>unseal(content,pass,'monitor'));
  assert.throws(()=>seal({},'abc','monitor'));
});

test('Sao lưu có mã hóa, kiểm tra khôi phục, không ghi đè',async t=>{
  const dir=workspace(t);
  const cfg=persistentSettings(dir);
  await populate(cfg.db);
  const original=JSON.parse(JSON.stringify(cfg.db.data));
  cfg.close();
  const file=join(dir,'copy.agd');
  const target=join(dir,'restored');
  const password=token();
  archive(dir,file,password);
  assert.ok(!readFileSync(file).includes(Buffer.from('Hà Nội')));
  assert.throws(()=>archive(dir,file,password));
  assert.throws(()=>restore(file,target,token()));
  assert.ok(!existsSync(target));
  restore(file,target,password);
  assert.throws(()=>restore(file,target,password));
  const restored=persistentSettings(target);
  assert.deepEqual(restored.db.data,original);
  restored.close();
});

test('Sao lưu không tự tạo kho rỗng khi chưa có dữ liệu',t=>{
  const dir=workspace(t);
  assert.throws(()=>archive(dir,join(dir,'test.agd'),token()));
  assert.ok(!existsSync(join(dir,'test.agd')));
});

test('Giám sát không nhận danh tính và không thể ghi qua HTTP',async t=>{
  const config=settings();
  await populate(config.db);
  const adminKey=token();
  const server=makeServer(config,{adminKey,role:'monitor'});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  const origin='http://127.0.0.1:'+server.address().port;
  let session;
  const post=body=>fetch(origin+'/api/admin',{method:'POST',headers:{
    origin,'Content-Type':'application/json',authorization:'Bearer '+session
  },body:JSON.stringify(body)});
  session=(await (await post({op:'login',key:adminKey})).json()).session;
  const snapshot=await (await post({op:'dashboard'})).json();
  assert.equal(snapshot.counts.users,1);
  assert.deepEqual(Object.keys(snapshot).sort(),['counts','role','rooms']);
  for(const op of ['entry','remove','block','vip','save','undo','site','hide','review']) {
    assert.equal((await post({op,role:'owner'})).status,403);
  }
  assert.equal((await post({op:'logout'})).status,200);
  assert.equal((await post({op:'view'})).status,401);
});

test('Vai trò và lệnh không được khai báo đều bị từ chối',()=>{
  assert.throws(()=>checkRole('other','view'),{status:403});
  assert.throws(()=>checkRole('owner','unknown'),{status:403});
});

test('Mất SQLite sau chuyển đổi không được nhập lại bản JSON cũ',t=>{
  const dir=workspace(t);
  writeFileSync(join(dir,'angiday.json'),JSON.stringify(settings().db.data));
  persistentSettings(dir).close();
  rmSync(join(dir,'angiday.sqlite'));
  assert.throws(()=>persistentSettings(dir));
  assert.ok(!existsSync(join(dir,'angiday.sqlite')));
});

test('Nguồn LAN bắt buộc dùng IPv4 riêng và HTTPS đúng cổng',()=>{
  for(const address of ['10.0.0.2','192.168.1.20','172.16.0.1','172.31.2.3']) {
    assert.ok(privateOrigin('https://'+address+':4380'));
  }
  for(const origin of ['https://0.0.0.0:4380','https://172.32.1.1:4380','https://example.org:4380',
    'http://10.0.0.2:4380','https://10.0.0.2:4381','https://10.0.0.2:4380/']) {
    assert.equal(privateOrigin(origin),false);
  }
});
