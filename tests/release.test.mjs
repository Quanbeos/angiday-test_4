import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync,writeFileSync,mkdtempSync,rmSync,readFileSync,readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { settings,menu } from '../server/settings.mjs';
import { makeServer } from '../server/http.mjs';
import { token } from '../server/security.mjs';
import { rooms } from '../server/rooms/service.mjs';
import { recipes } from '../web/player/recipes.mjs';
import { regions,rank,lookup } from '../shared/explore.mjs';

const create={op:'create',name:'An',mode:'battle',filter:{kind:'all',budget:0}};
async function signup(db,name='Minh'){
  let key;
  const password=token();
  const user=await db.account({op:'register',name,password},'',k=>key=k);
  const call=async(op,fields={})=>db.account({op,...fields},key,()=>{});
  return {user,call,id:db.actor(key),key,password};
}
async function http(t,cfg=settings(),adminKey){
  const server=makeServer(cfg,{adminKey});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  return (path,payload,cookie='',bearer='')=>fetch(origin+path,{method:payload?'POST':'GET',headers:{origin,cookie,'content-type':'application/json',authorization:bearer?'Bearer '+bearer:''},body:JSON.stringify(payload)});
}
test('Đủ ảnh và công thức gốc, biểu tượng mở rộng, âm thanh và đúng MIME',async t=>{
  const call=await http(t);
  assert.equal(recipes.length,30);
  assert(menu.slice(30).every(d=>d.icon&&d.family&&d.weapon));
  const names=readdirSync(new URL('../web/assets/',import.meta.url));
  assert.equal(names.filter(v=>v.endsWith('.mp3')).length,20);
  for(const [i] of recipes.entries())for(const prefix of ['dish','warrior'])assert(names.includes(prefix+i+'.webp'));
  for(const file of names){
    const res=await call('/assets/'+file);
    assert.equal(res.status,200,file);
    assert.equal(res.headers.get('content-type'),({mp3:'audio/mpeg',webp:'image/webp',ttf:'font/ttf'})[file.split('.').at(-1)]);
    assert((await res.arrayBuffer()).byteLength>300);
  }
  const res=await call('/');
  assert.match(res.headers.get('content-security-policy'),/media-src 'self'/);
  assert.equal((await call('/.local/angiday.json')).status,404);
  assert.equal((await call('/server/store.mjs')).status,404);
});
test('Quy tắc xếp món theo khu vực không dấu và món gần đây',()=>{
  assert.equal(regions.length,34);assert.equal(new Set(regions.map(r=>r[0])).size,34);
  assert.equal(lookup('QUANG NAM')[0],'Đà Nẵng');
  assert.equal(lookup('Bình Dương')[0],'TP.HCM');
  assert.equal(lookup('đắk lắk')[0],'Đắk Lắk');
  assert(!lookup(''));
  const p={fav:['mi-quang'],log:[]};
  assert.equal(rank(menu,p,lookup('Quảng Nam'),'',8)[0].d.id,'mi-quang');
  p.log=[{kind:'ate',id:'mi-quang'}];
  assert.notEqual(rank(menu,p,null,'hot',8)[0].d.id,'mi-quang');
});
test('Đăng ký và đăng xuất qua HTTP, thu hồi phiên, ẩn thông tin bí mật',async t=>{
  const call=await http(t);
  const password=token();
  const p={op:'register',name:'Lan',password};
  const res=await call('/api/me',p);
  assert.equal(res.status,200);
  assert.match(res.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  const cookie=res.headers.get('set-cookie').split(';')[0];
  const saved=await res.text();
  for(const v of [password,'salt','hash',cookie])assert(!saved.includes(v));
  assert.equal((await call('/api/me',p)).status,409);
  const fav={op:'fav',id:'pho-bo'};
  assert.equal((await call('/api/me',fav)).status,401);
  assert.deepEqual((await (await call('/api/me',fav,cookie)).json()).user.fav,['pho-bo']);
  assert.equal((await call('/api/me',{op:'logout'},cookie)).status,200);
  assert.equal((await call('/api/me',fav,cookie)).status,401);
  assert.equal((await call('/api/me',{...p,op:'login',password:token()})).status,401);
  assert.equal((await call('/api/me',{...p,op:'login'})).status,200);
});
test('Hai lượt đăng ký đồng thời cùng tên chỉ tạo một tài khoản',async()=>{
  const {db}=settings();
  const results=await Promise.allSettled([signup(db),signup(db)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(db.data.users.length,1);
});
test('Đổi xu, chống trừ lặp, không tăng xu khi xóa lịch sử và ghi lại',async()=>{
  let time=0;const {db}=settings(null,()=>time);const a=await signup(db);
  const log=kind=>a.call('record',{id:'banh-mi',kind});
  await assert.rejects(a.call('hat',{item:1}),{status:409});
  await log('draw');await log('pick');
  const first=await log('ate');
  assert.equal(first.user.coins,10);
  assert.deepEqual(first.user.log.map(h=>h.kind),['ate','pick','draw']);
  await a.call('clear');await log('ate');
  assert.equal((await a.call('hat',{item:1})).user.coins,0);
  assert.equal((await a.call('hat',{item:1})).user.coins,0);
  assert.equal(db.admin({op:'dashboard'}).ledger.length,1);
  time+=18*3600000;
  assert.equal((await log('ate')).user.coins,10);
});
test('Lưu tệp rồi khởi động lại giữ tài khoản và luật, phiên cũ hết hiệu lực',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'agd-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'state.json');
  const first=settings(file),a=await signup(first.db);
  first.save({rounds:4,seconds:9,maxPlayers:9},1);
  await a.call('avoid',{id:'tra-tac'});
  assert(!readFileSync(file,'utf8').includes(a.password));
  const second=settings(file);
  assert.equal(second.view().rules.rounds,4);
  assert.equal(second.undo(2).rules.rounds,3);
  assert(!second.db.actor(a.key));
  const result=await second.db.account({op:'login',name:'Minh',password:a.password},'',()=>{});
  assert.deepEqual(result.user.avoid,['tra-tac']);
});
test('Duyệt đóng góp tạo món, ẩn ở phòng mới, phản hồi chỉ hiện với người gửi',async()=>{
  const cfg=settings(),db=cfg.db,a=await signup(db);
  await a.call('suggest',{text:'Bánh thử riêng của hội',price:18000,kind:'food'});
  const t=db.admin({op:'dashboard'}).inbox[0];
  assert.equal(db.menu.length,710);
  db.admin({op:'review',id:t.id,approve:true,weapon:'Khiên lá'});
  assert.equal(db.menu.length,711);
  assert.equal(db.view(a.id).tickets[0].status,'Đã đăng');
  assert(!db.view().tickets.length);
  const api=rooms(db.menu,cfg);
  const r=api.create(create);const id=db.menu.at(-1).id;
  db.admin({op:'hide',id});
  assert(api.act(r.state.code,r.key,{op:'state'}).state.options.includes(id));
  assert(!api.create(create).state.options.includes(id));
  assert.equal(menu.length,710);
});
test('Admin khóa tài khoản sẽ kết thúc phiên ngay, mở lại không khôi phục phiên cũ',async()=>{
  const cfg=settings(),a=await signup(cfg.db);
  const api=rooms(menu,cfg);
  const r=api.create(create,a.id);
  cfg.db.admin({op:'block',id:a.id});
  assert(!cfg.db.actor(a.key));
  assert.throws(()=>api.act(r.state.code,r.key,{op:'state'}),{status:404});
  cfg.db.admin({op:'block',id:a.id});
  await assert.rejects(a.call('club',{title:'Hội test'}),{status:401});
});
test('Quyền chủ hội, đổi mã, hẹn giờ, vào đúng phòng và bảo vệ phòng riêng',async()=>{
  let time=0;
  const cfg=settings(null,()=>time),db=cfg.db,api=rooms(menu,cfg,()=>time);
  const a=await signup(db),b=await signup(db,'Hiếu');
  const c=(await a.call('club',{title:'Hội trưa'})).clubs[0];
  const fresh=(await a.call('rotate',{club:c.id})).clubs[0];
  await assert.rejects(b.call('joinClub',{invite:c.invite}),{status:404});
  assert.equal((await b.call('joinClub',{invite:fresh.invite})).clubs[0].invite,undefined);
  const plan={club:c.id,at:5000,mode:'battle'};
  await assert.rejects(b.call('plan',plan),{status:403});
  await a.call('plan',plan);
  const body={...create,club:c.id};
  assert.throws(()=>api.create(body,a.id),{status:409});
  time=5000;
  const r=api.create(body,a.id);
  assert.throws(()=>api.act(r.state.code,null,{op:'join',name:'Tú'}),{status:403});
  const s=api.create({...body,name:'Hiếu'},b.id);
  assert.equal(s.state.code,r.state.code);
  const re=api.create(body,a.id);assert.equal(re.state.members.length,2);
  assert.throws(()=>api.act(r.state.code,r.key,{op:'state'},a.id),{status:404});
  await b.call('exit',{club:c.id});
  assert.throws(()=>api.act(r.state.code,s.key,{op:'state'},b.id),{status:403});
});
test('Đấu tập 3 hiệp, không nhận điểm xếp hạng hoặc xu',async()=>{
  let now=0;const cfg=settings(),a=await signup(cfg.db);
  const api=rooms(menu,cfg,()=>now),r=api.create(create,a.id);
  const move=(op,x={})=>api.act(r.state.code,r.key,{op,...x},a.id).state;
  assert.throws(()=>move('practice',{version:1}),{status:409});
  move('dish',{id:'pho-bo'});
  const s=move('practice',{version:1});
  assert.equal(s.phase,'battle');assert.notEqual(s.members[1].dish,'pho-bo');assert(!s.members[1].move);
  for(let i=1;i<=3;i++){
    move('move',{round:i,choice:'Đỡ'});now+=5000;
  }
  now+=10000;
  assert.equal(move('state').phase,'done');
  assert.equal(cfg.db.view(a.id).user.xp,0);
});
test('Chỉ cộng thưởng trận một lần và không tiết lộ lựa chọn riêng',async()=>{
  const cfg=settings(),a=await signup(cfg.db),b=await signup(cfg.db,'Lan');
  const api=rooms(menu,cfg);
  const first=api.create({...create,mode:'couple'},a.id);
  const code=first.state.code;
  const friend=api.act(code,'',{op:'join',name:'Lan'},b.id);
  const x=(op,fields={})=>api.act(code,first.key,{op,...fields},a.id).state;
  const y=(op,fields={})=>api.act(code,friend.key,{op,...fields},b.id).state;
  y('ready',{version:1,ready:true});x('start',{version:1});
  const [one,two,three,four]=first.state.options;
  x('likes',{ids:[one,two,three]});
  assert(!JSON.stringify(y('state').members).includes(one));
  y('likes',{ids:[two,one,four]});
  for(let i=0;i<5;i++)x('state');
  const u=cfg.db.view(a.id).user;
  assert.equal(u.xp,5);assert.equal(u.log.length,1);
  assert.deepEqual(u.log[0].ids,[one,two]);
});
test('Thử thách cần toàn bộ thành viên đồng ý, chỉ chủ phòng được mời ra',()=>{
  const api=rooms(menu,settings());
  const a=api.create({...create,dare:true});
  const b=api.act(a.state.code,null,{op:'join',name:'B',avoid:['pho-bo']});
  const send=(member,body)=>api.act(a.state.code,member.key,body).state;
  assert(!send(a,{op:'consent',ok:true}).agreed);
  assert(send(b,{op:'consent',ok:true}).agreed);
  assert.throws(()=>send(b,{op:'remove',name:'An'}),{status:403});
  assert(send(a,{op:'remove',name:'B'}).options.includes('pho-bo'));
  assert.throws(()=>send(b,{op:'state'}),{status:404});
});
test('Nội dung đúng hạn, dữ liệu riêng không xuất hiện trong danh sách công cộng',async t=>{
  let time=0;
  const cfg=settings(null,()=>time),k=token();
  const call=await http(t,cfg,k);
  const admin=async(body,auth)=>(await call('/api/admin',body,'',auth));
  const session=(await (await admin({op:'login',key:k})).json()).session;
  const entry={op:'entry',adminRevision:0,type:'deal',title:'Bữa trưa',detail:'Mã TEST',url:'https://example.org',expires:500};
  assert.equal((await admin(entry)).status,401);
  assert.equal((await admin({...entry,url:'http://example.org'},session)).status,400);
  assert.equal((await admin(entry,session)).status,200);
  assert.equal(cfg.db.view().entries.length,1);
  time=500;
  assert.equal(cfg.db.view().entries.length,0);
  assert(!('audit' in cfg.db.view()));
});
test('Mã QR tạo cục bộ, ma trận vuông và chỉ nhận mã phòng đúng định dạng',async t=>{
  const call=await http(t);
  const res=await call('/api/qr',{code:'AAAAAAAAAAAA'});
  const qr=await res.json();
  assert(qr.length>=21 && qr.every(row=>row.length===qr.length && row.every(v=>typeof v==='boolean')));
  assert.equal((await call('/api/qr',{code:'bad'})).status,400);
});
test('VIP có hạn chỉ đổi hiển thị, không cấp điểm hoặc làm thay đổi luật',async()=>{
  let time=1;
  const cfg=settings(null,()=>time),a=await signup(cfg.db);
  const rules=cfg.view();
  cfg.db.admin({op:'entry',type:'ad',title:'Nội dung',detail:'Thử nghiệm',expires:30*86400000});
  assert.equal(cfg.db.view(a.id).entries.length,1);
  await assert.rejects(a.call('vip',{days:90}),{status:400});
  cfg.db.admin({op:'vip',id:a.id,days:7});
  assert.equal(cfg.db.view(a.id).entries.length,0);
  assert.equal(cfg.db.view(a.id).user.xp,0);
  assert.deepEqual(cfg.view(),rules);
  time+=7*86400000;
  assert.equal(cfg.db.view(a.id).entries.length,1);
  assert.equal(cfg.db.view(a.id).user.vip,false);
});
test('Trận HTTP hai tài khoản độc lập cập nhật đúng XP, số trận thắng, lịch sử và xu',async t=>{
  let now=Date.now();
  const cfg=settings(null,()=>now);
  const server=makeServer(cfg,{now:()=>now});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  function player(){
    const storage=new Map();
    return async(path,payload)=>{
      const res=await fetch(origin+path,{method:payload?'POST':'GET',headers:{origin,'content-type':'application/json',cookie:[...storage.values()].join('; ')},body:JSON.stringify(payload)});
      const c=res.headers.get('set-cookie')?.split(';')[0];
      if(c)storage.set(c.split('=')[0],c);
      assert.equal(res.status,200,payload?.op);
      return res.json();
    };
  }
  const a=player(),b=player();
  await a('/api/me',{op:'register',name:'Anh',password:token()});
  await b('/api/me',{op:'register',name:'Bảo',password:token()});
  const room=await a('/api/rooms',create);
  const path='/api/rooms/'+room.code;
  await b(path,{op:'join',name:'Bảo'});
  await a(path,{op:'dish',id:'pho-bo'});
  await b(path,{op:'dish',id:'banh-mi'});
  await b(path,{op:'ready',ready:true,version:1});
  await a(path,{op:'start',version:1});
  for(let round=1;round<=3;round++){
    await Promise.all([a(path,{op:'move',round,choice:'Đánh'}),b(path,{op:'move',round,choice:'Phá'})]);
    now+=5000;
  }
  const end=await a(path,{op:'state'});
  assert.equal(end.members[0].score,4);
  assert.deepEqual((await b(path,{op:'state'})).result.dishes,['pho-bo']);
  const host=(await a('/api/me')).user,friend=(await b('/api/me')).user;
  assert.deepEqual([host.xp,host.wins,host.coins,friend.xp,friend.wins,friend.coins],[20,1,5,5,0,1]);
  assert.deepEqual(host.log[0].ids,['pho-bo']);
});

test('Gia hạn VIP giữ số ngày còn lại, hết hạn tính từ hiện tại', async () => {
  let now = 1000;
  const { db } = settings(null, () => now);
  const { id } = await signup(db);
  const day = 86400000;
  const grant = days => db.admin({ op: 'vip', days, id }).users[0].vipUntil;
  const first = grant(30);
  now += day;
  assert.equal(grant(7), first + 7 * day);
  now += 50 * day;
  assert.equal(grant(7), now + 7 * day);
  assert.equal(grant(0), 0);
});

test('Phiên thứ sáu thay phiên cũ nhất và khóa thu hồi toàn bộ', async () => {
  const { db } = settings();
  const user = await signup(db);
  const keys = [];
  for (let n = 0; n < 5; n++) {
    await db.account({ op: 'login', name: 'Minh', password: user.password }, '', k => keys.push(k));
  }
  assert.equal(db.actor(user.key), undefined);
  assert.ok(keys.every(k => db.actor(k) === user.id));
  db.admin({ op: 'block', id: user.id });
  db.admin({ op: 'block', id: user.id });
  assert.ok(keys.every(k => db.actor(k) === undefined));
});

test('Từ chối mật khẩu Unicode không hợp lệ trước khi tạo tài khoản', async () => {
  const { db } = settings();
  await assert.rejects(db.account({ op: 'register', name: 'An', password: token()+ '\ud800' }, '', () => {}), { status: 400 });
  assert.equal(db.data.users.length, 0);
});

test('Ghi tệp riêng, giữ nguyên tệp tạm cũ và phiên bản sau khi mở lại', t => {
  const dir = mkdtempSync(join(tmpdir(), 'angiday-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'store.json');
  writeFileSync(file + '.tmp', 'previous');
  const { db } = settings(file);
  db.admin({ op: 'site', title: 'Bếp Việt', tips: false, adminRevision: 0 });
  assert.equal(readFileSync(file + '.tmp', 'utf8'), 'previous');
  assert.equal(readdirSync(dir).length, 2);
  const restored = settings(file).db;
  assert.equal(restored.data.adminRevision, 1);
  assert.throws(() => restored.admin({ op: 'site', title: 'Cũ', tips: true, adminRevision: 0 }), {status:409});
  assert.equal(restored.data.title, 'Bếp Việt');
});

test('Đọc cấu trúc 0.3.0 chưa có phiên bản Admin, giữ tài khoản cũ', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'angiday-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'old.json');
  const initial = settings().db;
  const member = await signup(initial);
  const old = structuredClone(initial.data);
  delete old.adminRevision;
  writeFileSync(file, JSON.stringify(old));
  const db = settings(file).db;
  assert.equal(db.data.adminRevision, 0);
  db.admin({ op: 'site', title: 'Mới', tips: true, adminRevision: 0 });
  const reopened = settings(file).db;
  assert.equal(reopened.data.adminRevision, 1);
  let key;
  await reopened.account({ op: 'login', name: 'Minh', password: member.password }, '', k => key = k);
  assert.equal(reopened.actor(key), member.id);
});

test('Lỗi thay tệp không công bố thay đổi và không để lại tệp tạm', t => {
  const dir = mkdtempSync(join(tmpdir(), 'angiday-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'data.json');
  const db = settings(file).db;
  const original = db.data.title;
  mkdirSync(file);
  assert.throws(() => db.admin({op:'site',title:'Chưa lưu',tips:false,adminRevision:0}));
  assert.equal(db.data.title, original);
  assert.equal(db.data.adminRevision, 0);
  assert.deepEqual(readdirSync(dir), ['data.json']);
});
