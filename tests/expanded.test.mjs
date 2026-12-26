import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {menu,settings} from '../server/settings.mjs';
import {makeServer} from '../server/http.mjs';
import {rooms} from '../server/rooms/service.mjs';
import {candidates,validFilter,defaults,regionalNames,displayDish,namesOf,meals,tastes,pastMeals,sample} from '../shared/catalog.mjs';
import {regions,lookup} from '../shared/explore.mjs';
import {matches,routeURL,searchURL,validity} from '../shared/maps.mjs';

const asId=id=>menu.find(d=>d.id===id);
const asName=name=>menu.find(d=>d.name===name);
const pool=(changes={},avoid=[])=>candidates(menu,{...defaults,...changes},avoid);
const pair=(mode,changes={},join={})=>{
  const cfg=settings();
  const api=rooms(menu,cfg);
  const h=api.create({op:'create',mode,name:'An',filter:{...defaults,...changes}});
  const c=h.state.code;
  const j=api.act(c,null,{op:'join',name:'Bình',...join});
  const player=who=>(op='state',fields={})=>api.act(c,who.key,{op,...fields}).state;
  const a=player(h),b=player(j);
  const start=()=>{
    const version=b().version;
    b('ready',{version,ready:true});
    return a('start',{version});
  };
  return {a,b,start};
};
test('Danh mục 710 nhóm, 804 tên, 150 ưu tiên và đúng vai trò từng món',()=>{
  assert.equal(new Set(menu.map(m=>m.name)).size,710);
  assert.equal(new Set(menu.flatMap(m=>m.variants)).size,804);
  assert.equal(menu.filter(d=>d.priority).length,150);
  assert.deepEqual([...'nmhvu'].map(k=>menu.filter(d=>d.role===k).length),[291,109,75,178,57]);
  assert.equal(pool().length,710);
  for(const d of menu)assert(d.meals.length && d.meals.every(k=>meals[k]) && d.tastes.every(k=>tastes[k]));
});
test('Đối chiếu 477 liên kết món và địa bàn với đúng 196 nguồn',()=>{
  const src=JSON.parse(readFileSync(new URL('../data/sources.json',import.meta.url)));
  assert.equal(src.urls.length,196);
  assert.equal(src.mentions.length,477);
  assert.equal(new Set(src.mentions.map(x=>x[2])).size,63);
  for(const [id,name,area,i] of src.mentions){
    assert(lookup(area));assert(asId(id).places[area].includes(name));assert.equal(new URL(src.urls[i-1]).protocol,'https:');
  }
  for(const [area] of regions)assert(pool({area,local:true,meal:'main'}).length>=3,area);
});
test('Lọc địa danh mới, cũ, tên gọi khác và biến thể không bị nhân đôi',()=>{
  const n=pool({meal:'lunch',area:'Quảng Nam',local:true,min:30000,budget:50000}).map(d=>displayDish(d,'Quảng Nam').name);
  assert.deepEqual(n.sort(),['Mì Quảng','Cao lầu','Cơm gà Tam Kỳ'].sort());
  const g=asName('Cơm gà');
  assert(!regionalNames(g,'Bình Dương').length);
  assert.equal(displayDish(g,'Phú Yên').name,'Cơm gà Phú Yên');
  assert.equal(displayDish(g,'','com ga hoi an').name,'Cơm gà Hội An');
  assert.equal(pool({area:'Đà Nẵng',local:true}).filter(m=>m.id===g.id).length,1);
  assert.equal(displayDish(asName('Phở khô'),'','pho hai to').name,'Phở hai tô');
  assert.equal(displayDish(asName('Bún mắm cua'),'','bun cua thoi').name,'Bún cua thối');
  assert(pool({area:'Vũng Tàu',local:true}).some(m=>m.name==='Bánh khọt'));
});
test('Mọi tổ hợp bữa và khẩu vị giữ đúng vai trò, dự toán, loại trừ',()=>{
  for(const meal of Object.keys(meals))for(const taste of Object.keys(tastes)){
    const result=pool({meal,taste,min:30000,budget:50000},['pho-bo']);
    const expected=menu.filter(d=>d.id!=='pho-bo'&&d.price>=30000&&d.price<=50000&&(meal==='any'||d.meals.includes(meal))&&(taste==='any'||d.tastes.includes(taste)));
    assert.deepEqual(result,expected);
  }
  assert(pool({meal:'lunch'}).every(d=>d.role==='n'));
  assert.equal(pool({meal:'drink',taste:'grill'}).length,0);
  assert.equal(pool({min:40000,budget:40000}).length,menu.filter(m=>m.price===40000).length);
});
test('Không hạ điều kiện với ngân sách đảo, địa danh lạ hay dữ liệu lạ',()=>{
  for(const bad of [{budget:10,min:11},{min:-1},{area:'Nước khác'},{local:true},{local:'true'},{taste:'constructor'},{meal:[]},{area:null},{other:1}]){
    assert(!validFilter({...defaults,...bad}));assert.deepEqual(pool(bad),[]);
  }
  assert.deepEqual(pool({},menu.map(d=>d.id)),[]);
});
test('Chọn ngẫu nhiên tránh trùng nhóm và 5 lần ăn gần nhất',()=>{
  const list=menu.slice(0,11),log=list.map(d=>({id:d.id,kind:'ate'}));
  const recent=pastMeals([{kind:'draw',id:'x'},...log]);
  assert.deepEqual(recent,list.slice(0,5).map(d=>d.id));
  const batch=sample(list,6,recent);
  assert.equal(new Set(batch).size,6);assert(batch.every(d=>!recent.includes(d.id)));
  assert.deepEqual(sample([],6),[]);
  assert.deepEqual(sample([list[0]],6,recent),[list[0]]);
  assert.equal(sample(menu,710).length,710);
});
for(const [mode,max] of [['vote',8],['couple',12],['battle',710]]){
  test(mode+' · Tôn trọng ngân sách, loại trừ, bộ lọc cá nhân và lựa chọn chung',()=>{
    const g=pair(mode,{meal:'lunch',min:30000,budget:50000},{personal:{...defaults,taste:'veg'},avoid:['com-chay']});
    const expected=pool({meal:'lunch',min:30000,budget:50000,taste:'veg'},['com-chay']);
    const ids=g.a().options;
    assert(ids.length>0);
    assert.equal(ids.length,Math.min(max,expected.length));assert.deepEqual(g.b().options,ids);
    assert(ids.every(id=>expected.includes(asId(id))));
    if(mode==='battle')assert.throws(()=>g.b('dish',{id:'pho-bo'}),{status:400});
    if(mode==='vote'){g.start();assert.throws(()=>g.b('vote',{choice:'pho-bo',round:1}),{status:400});}
    if(mode==='couple'){g.start();assert.throws(()=>g.a('likes',{ids:['pho-bo']}),{status:400});}
  });
}
test('Đổi lượt rút không trùng và buộc khách xem lại, không cho khách tự đổi',()=>{
  for(const [mode,limit] of [['vote',8],['couple',12]]){
    const g=pair(mode);
    const {options,version}=g.a();
    assert.equal(options.length,limit);
    assert.throws(()=>g.b('shuffle',{version}),{status:403});
    g.b('ready',{version,ready:true});
    const next=g.a('shuffle',{version});
    assert(!g.b().me.ready);assert(!options.some(id=>next.options.includes(id)));
    assert.throws(()=>g.a('start',{version}),{status:409});
  }
});
test('Vào phòng không có giao lựa chọn phải báo lỗi và giữ nguyên chỗ',()=>{
  const api=rooms(menu,settings());
  const h=api.create({op:'create',name:'An',mode:'couple',filter:{...defaults,meal:'lunch'}});
  assert.throws(()=>api.act(h.state.code,null,{op:'join',name:'B',personal:{...defaults,meal:'drink'}}),{status:409});
  assert.equal(api.act(h.state.code,h.key,{op:'state'}).state.members.length,1);
});
test('Một món duy nhất vẫn cần hai lượt thích nếu chơi Cặp đôi',()=>{
  const only=menu.slice(1).map(d=>d.id);
  const g=pair('couple',{},{avoid:only});
  assert.deepEqual(g.start().options,['pho-bo']);
  g.a('likes',{ids:['pho-bo']});
  assert.deepEqual(g.b('likes',{ids:[]}).result.dishes,[]);
  assert.deepEqual(pair('vote',{},{avoid:only}).start().result.dishes,['pho-bo']);
});
test('Gửi danh sách tránh 709 món qua HTTP và giới hạn nội dung ngoài danh sách',async t=>{
  const web=makeServer(settings());
  web.listen(0,'127.0.0.1');await once(web,'listening');
  t.after(()=>{web.closeAllConnections();web.close();});
  const origin='http://127.0.0.1:'+web.address().port;
  const post=body=>fetch(origin+'/api/rooms',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const body={op:'create',mode:'vote',name:'An',filter:defaults,avoid:menu.slice(0,-1).map(d=>d.id)};
  const r=await post(body);assert.equal(r.status,200);assert.deepEqual((await r.json()).options,[menu.at(-1).id]);
  assert.equal((await post({...body,name:'a'.repeat(5000)})).status,413);
  assert.equal((await post({...body,name:'a'.repeat(34000)})).status,413);
});
test('Google Maps · toàn bộ tên nhóm, biến thể và bí danh giữ đúng chuỗi tìm kiếm tiếng Việt',()=>{
  for(const d of menu)for(const name of namesOf(d)){
    const u=new URL(searchURL(name,'Quảng Nam','Hội An'));
    assert.equal(u.origin,'https://www.google.com');assert.equal(u.pathname,'/maps/search/');
    assert.equal(u.searchParams.get('query'),name+', Hội An, Quảng Nam, Việt Nam');
    assert.equal(u.searchParams.get('api'),'1');assert(!u.searchParams.has('destination_place_id'));
  }
  const extra=new URL(searchURL('Ốc & cua + bún','TP.HCM','P. 1 & 2'));
  assert.equal(extra.searchParams.get('query'),'Ốc & cua + bún, P. 1 & 2, Thành phố Hồ Chí Minh, Việt Nam');
  assert.equal(new URL(searchURL('Cao lầu')).searchParams.get('query'),'Cao lầu, gần đây');
});
const store={op:'entry',title:'Quán minh họa',detail:'Dữ liệu kiểm thử',area:'Quảng Nam',type:'store',dish:'com-ga',menuName:'Cơm gà Hội An',
  address:'10 đường thử nghiệm',url:'https://example.org/thuc-don',checked:true,placeId:'ChIJTESTPLACEEXAMPLEID',expires:1e12};
test('Chỉ đường chỉ ghép đúng vùng, tên biến thể, nhóm, thời hạn và Place ID',()=>{
  let now=500;
  const db=settings(null,()=>now).db;
  db.admin(store);
  const entries=db.view().entries;
  const d=displayDish(asId('com-ga'),'','Cơm gà Hội An');
  assert.equal(matches(entries,d,'Quang Nam',now).length,1);
  for(const diff of [{name:'Cơm gà Tam Kỳ'},{id:'pho-bo'}])assert.deepEqual(matches(entries,{...d,...diff},store.area,now),[]);
  assert.deepEqual(matches(entries,d,'Đà Nẵng',now),[]);
  assert.deepEqual(matches(entries,d,'',now),[]);
  const dest=new URL(routeURL(entries[0],now));
  assert.equal(dest.pathname,'/maps/dir/');
  assert.equal(dest.searchParams.get('destination_place_id'),store.placeId);
  assert(dest.searchParams.get('destination').includes(store.address));
  now+=validity;
  assert.deepEqual(matches(entries,d,store.area,now),[]);assert.equal(routeURL(entries[0],now),null);
});
test('Không cho quản trị xác nhận thiếu bằng chứng hay gán sai nhóm',()=>{
  const db=settings().db;
  for(const bad of [{menuName:'Bún bò Huế'},{menuName:''},{checked:false},{area:'Tỉnh X'},{url:''},{address:''},{placeId:'a/b'},{type:'deal'}]){
    assert.throws(()=>db.admin({...store,...bad}),{status:400});
  }
  assert.deepEqual(db.view().entries,[]);
});
import { checkPlace } from '../server/places.mjs';
import { referenceFor } from '../shared/maps.mjs';
test('Dữ liệu danh bạ đối chiếu theo đúng địa bàn, không trở thành đường đi',()=>{
  assert(referenceFor(asId('com-tam'),'Dong Nai')?.startsWith('https://www.foody.vn/'));
  assert(!referenceFor(asId('com-tam'),'Bình Dương'));
  assert(!referenceFor({...asId('com-tam'),name:'Cơm sườn nướng'},'Đồng Nai'));
  assert.equal(routeURL({type:'store',url:referenceFor(asId('com-tam'),'Đồng Nai')}),null);
});
test('Google Places tùy chọn · kiểm tra với phản hồi mô phỏng, đóng khi không khớp',async()=>{
  const place={id:store.placeId,displayName:{text:store.title},formattedAddress:store.address+', Quảng Nam, Việt Nam',
    addressComponents:[{types:['country'],shortText:'VN'}],businessStatus:'OPERATIONAL'};
  let target,options;
  await checkPlace(store,'test-key',async(u,o)=>{target=u;options=o;return Response.json(place);});
  assert.equal(new URL(target).origin,'https://places.googleapis.com');
  assert(!target.includes('test-key'));
  assert.equal(options.headers['X-Goog-Api-Key'],'test-key');
  assert.equal(options.redirect,'error');
  for(const bad of [{id:'wrong'},{businessStatus:'CLOSED_TEMPORARILY'},{addressComponents:[]},{displayName:{text:'Chi nhánh khác'}},{formattedAddress:'Địa chỉ khác'}])
    await assert.rejects(checkPlace(store,'x',async()=>Response.json({...place,...bad})),{status:409});
  await assert.rejects(checkPlace(store,'x',async()=>Response.error()),{status:502});
});
test('Lúc bấm chỉ đường, máy chủ kiểm tra lại việc gỡ quán và hạn xác nhận',async t=>{
  let at=100000;
  const config=settings(null,()=>at);
  const web=makeServer(config,{now:()=>at});
  web.listen(0,'127.0.0.1');await once(web,'listening');
  t.after(()=>{web.closeAllConnections();web.close();});
  const origin='http://127.0.0.1:'+web.address().port;
  const go=id=>fetch(origin+'/go/place/'+id,{redirect:'manual'});
  const first=config.db.admin(store).entries[0];
  const r=await go(first.id);
  assert.equal(r.status,302);assert.equal(r.headers.get('location'),routeURL(first,at));
  config.db.admin({op:'remove',id:first.id});
  assert.equal((await go(first.id)).status,410);
  const second=config.db.admin(store).entries[0];
  at+=validity;
  assert.equal((await go(second.id)).status,410);
});
