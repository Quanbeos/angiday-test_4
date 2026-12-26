import {modes} from '../../shared/rules.mjs';
import {candidates,defaults,namesOf,displayDish,pastMeals,sample,regionalNames,roles} from '../../shared/catalog.mjs';
import {normalize,filterOf,ribbon,moreFilters,openButton} from './filters.mjs';
import {result} from '../common/ui.mjs';
import {destinations} from './views.mjs';
import {norm,lookup,rank,hats} from '../../shared/explore.mjs';
import {request} from '../common/api.mjs';
import {$,el,button,message,explain,price} from '../common/ui.mjs';
import {roomClient} from './room.mjs';
import {solo} from './solo.mjs';
import {art,portrait,play,read,write,sound,saveSound,copy} from './media.mjs';
import {field,input,small,row,stack,muted,linkBtn,close,popup,guide,submit,select,checkbox,areaInput,maps,promotions,tools} from './views.mjs';

const root=$('#home');
const options=normalize(read('prefs',{}));
const savedGuest=read('guest',{});
const guest={};
for(const k of ['log','fav','avoid'])guest[k]=Array.isArray(savedGuest[k])?savedGuest[k].filter(v=>k==='log'?v&&typeof v==='object':typeof v==='string'):[];

const byId=id=>menu.find(d=>d.id===id);
const active=()=>menu.filter(d=>!data.hidden.includes(d.id));
const profile=()=>data.user||guest;
const filter=()=>filterOf(options);
const pool=()=>candidates(active(),filter(),profile().avoid).map(d=>displayDish(d,options.area));
const recent=()=>pastMeals(profile().log);
let opened=[];
function updateFilters(delta) {
  Object.assign(options,delta);write('prefs',options);render();
}
const kinds=[['all','Ăn & uống'],['food','Món ăn'],['drink','Đồ uống']];
const previous={};
const logNames={draw:'Kết quả chơi',win:'Kết quả của hội',pick:'Đã chốt',ate:'Đã ăn'};
const titles={home:'Ăn gì đây?',map:'Quán gần bạn',deals:'Săn deal',club:'Ăn cùng hội',me:'Của tôi'};
let data,menu,client,tab='home',mode='',search='',queue=Promise.resolve();
const hooks={
  photo:portrait,share:true,record,recent,
  tools:(d,at=options.area)=>tools(d,profile(),toggle,record,at,data.entries),
  done:s=>{
    if(data.user && s.practice && s.result.dishes.length)record(byId(s.result.dishes[0]),'draw');
    else if(!data.user && s.result.dishes.length) {
      guest.log.unshift({ids:s.result.dishes,kind:s.practice?'draw':'win',at:Date.now()});
      guest.log.splice(100);write('guest',guest);
    }
    else reload().catch(explain);
  }
};
function setMenu(items){menu=items.map((d,art)=>({...d,art}));}
async function reload(){
  const [catalog,latest]=await Promise.all([request('/api/menu'),request('/api/me')]);
  if(menu)menu.splice(0,menu.length,...catalog.map((d,art)=>({...d,art})));
  else setMenu(catalog);
  data=latest;
}
function save(b){
  const next=queue.then(async()=>{data=await request('/api/me',b);});
  queue=next.catch(()=>{});
  return next;
}
async function record(d,kind){
  try{
    if(data.user)await save({op:'record',id:d.id,kind,label:d.name});
    else {
      guest.log.unshift({kind,id:d.id,label:d.name,at:Date.now()});guest.log.splice(100);write('guest',guest);
    }
    if(kind==='pick'){play('confirm');message('Đã lưu '+d.name+' vào lịch sử chốt món.');}
    return true;
  }catch(e){explain(e);return false;}
}
async function toggle(op,d,btn){
  btn.disabled=true;
  try{
    if(data.user)await save({op,id:d.id});
    else {
      const a=guest[op],i=a.indexOf(d.id);
      if(i<0)a.push(d.id);else a.splice(i,1);
      write('guest',guest);
    }
    const on=profile()[op].includes(d.id);
    btn.textContent=op==='fav'?(on?'♥ Đã thích':'♡ Yêu thích'):(on?'Bỏ loại trừ':'Loại khỏi gợi ý');
    play(op==='fav'?'heart':'tap');
    if(!client.mode() && !mode)render();
  }catch(e){explain(e);}finally{btn.disabled=false;}
}
function details(d,area=options.area){
  const pin=button('Chốt món',async()=>{if(await record(d,'pick')){pin.disabled=true;pin.textContent='✓ Đã chốt';}});
  popup(d.name,el('div','duo',portrait(d),portrait(d,true)),el('strong','','Dự toán '+price(d.price)+' / người · '+d.weapon),pin,hooks.tools(d,area));
}
function tile(d,why='',area=options.area){
  const b=button('',()=>details(d,area),'food-tile');
  b.setAttribute('aria-label',d.name+' · '+price(d.price));
  b.append(portrait(d),el('b','',d.name),small('~'+price(d.price)+(why?' · '+why:'')));
  return b;
}
function soundIcon(){
  $('#sound-on').classList.toggle('off',!sound.on);
  $('#sound-off').classList.toggle('off',sound.on);
}
function soundPanel(){
  const [on,enable]=checkbox('Bật âm thanh',sound.on);
  const [less,reduce]=checkbox('Giảm chuyển động',sound.reduce);
  const volume=input('',sound.vol,'range');volume.min=0;volume.max=100;
  const label=el('b','',sound.vol+'%');
  function update(){
    sound.on=enable.checked;sound.vol=Number(volume.value);sound.reduce=reduce.checked;
    saveSound();soundIcon();label.textContent=sound.vol+'%';play('on');
  }
  enable.onchange=reduce.onchange=volume.onchange=update;
  volume.oninput=()=>{label.textContent=volume.value+'%';};
  popup('Âm thanh & hiệu ứng',on,field('Âm lượng',volume),label,less,small('Tùy chọn được lưu trên trình duyệt này.'),button('Xong',close));
}
function filters(){
  moreFilters(options,active(),profile().avoid,data.tips,updateFilters);
}
function go(next,sub=''){
  if(client.mode())return;
  tab=next;mode=sub;search='';
  if(location.hash!=='#'+tab+(mode?'/'+mode:''))history.pushState(null,'','#'+tab+(mode?'/'+mode:''));
  render();window.scrollTo(0,0);
}
function join(code=''){
  if(client.mode())return;
  const room=input('12 ký tự',code,'text',12);room.pattern='[A-Fa-f0-9]{12}';room.required=true;
  const name=input('Biệt danh',data.user?.name||'','text',24);name.required=true;
  const [label,also]=checkbox('Áp dụng thêm bộ lọc cá nhân của tôi',true);
  popup('Vào phòng',submit('Tham gia',async()=>{
    await reload();
    await client.enter(room.value.trim().toUpperCase(),{op:'join',name:name.value,avoid:profile().avoid,recent:recent(),...(also.checked?{personal:filter()}:{})});
    close();history.replaceState(null,'','#home');
  },field('Mã phòng',room),field('Tên trong phòng',name),label,small('Món bạn loại trừ sẽ được bỏ khỏi danh sách chung.')));
}
function game(){
  const panel=el('section','stage');
  const list=pool();
  root.append(el('div','intro',muted('← Trang chủ',()=>go('home')),row(linkBtn('Cách chơi',()=>guide(mode)),muted('Bộ lọc · '+list.length,filters))),ribbon(options,updateFilters),panel);
  if(!list.length){
    panel.append(el('h2','','Chưa có món phù hợp'),small('Hãy kiểm tra ngân sách, khẩu vị, địa bàn hoặc món đã loại.'),button('Chỉnh bộ lọc',filters));
    return;
  }
  if(mode==='box'||mode==='claw'){
    const fresh=()=>solo(panel,mode,pool(),previous,{...hooks,again:fresh});
    fresh();return;
  }
  const name=input('Ví dụ Quân',data.user?.name||previous.name||'','text',24);name.required=true;
  name.oninput=()=>{previous.name=name.value;};
  const [opt,dare]=checkbox('Mời cả hội chơi thử thách vui',false);
  const info=mode==='battle'?data.rules.rounds+' hiệp · '+data.rules.seconds+' giây mỗi hiệp · '+list.length+' món':mode==='couple'?'2 người · Chỉ hiện món cùng thích':'Mỗi người một phiếu kín';
  panel.append(art(({battle:'hero',vote:'mode1',couple:'mode2'})[mode],'','reveal'),el('h1','',modes[mode]),el('p','',info),...(mode==='battle'?[small(data.title)]:[]),
    submit('Tạo phòng',async()=>{
      await client.enter('',{op:'create',mode,name:name.value,filter:filter(),avoid:profile().avoid,recent:recent(),dare:dare.checked});
    },field('Biệt danh của bạn',name),...(mode==='battle'?[opt]:[])),
    linkBtn('Đã có mã? Vào phòng',()=>join()));
  if(mode==='battle')panel.append(small('Muốn tập một mình? Tạo phòng, chọn chiến binh rồi bấm Đấu tập với Cáo.'));
}
function quickBox(){
  const available=pool();
  if(!available.length)return filters();
  const bag=available.filter(d=>!opened.includes(d.id));
  const choices=bag.length?bag:available.filter(d=>d.id!==previous.box);
  const dish=sample(choices.length?choices:available,1,recent())[0];
  previous.box=dish.id;opened=[dish.id,...opened.filter(id=>id!==dish.id)].slice(0,5);
  play('open');
  const show=()=>{
    popup('Hộp bí mật',result(dish,quickBox,hooks));
    record(dish,'draw');play('gift');
  };
  const present=$('.feast .present');
  if($('#popup').open||!present?.animate||sound.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches)return show();
  const b=$('.open-gift');b.disabled=true;
  const motion=present.animate([{transform:'rotate(0)'},{transform:'rotate(-12deg) scale(1.12)'},{transform:'rotate(10deg)'},{transform:'scale(1.28)'}],{duration:390});
  motion.finished.finally(()=>{
    b.disabled=false;
    if(present.isConnected&&!$('#popup').open&&!client.mode())show();
  }).catch(()=>{});
}
function home(){
  const list=pool();
  const hero=el('section','feast');
  const headline=el('div','headline',art('fox','','chef'),
    el('div','headline-copy',el('h1','','Hôm nay ',el('em','','ăn gì?')),
    el('p','','Để Cáo chọn một món ngon cho bạn!')),art('mode0','','present'));
  const open=openButton(quickBox);
  if(!list.length)open.disabled=true;
  const status=linkBtn(list.length?'Bộ lọc · '+list.length+' nhóm phù hợp'+(options.local?' · Chỉ địa phương':'')+' ›':'Không có món phù hợp · Đổi bộ lọc',filters);
  status.classList.add('pool-count');
  const local=options.area?linkBtn(options.local?'Mở rộng ra cả nước':'Chỉ món tại '+options.area,()=>updateFilters({local:!options.local})):null;
  const actions=el('div','pool-settings',status);
  if(local)actions.append(local);
  hero.append(headline,ribbon(options,updateFilters),open,actions);
  const cards=el('div','modes');
  for(const [i,id] of ['battle','vote','couple','claw'].entries()){
    const card=button('',()=>go('home',id),'mode tint'+i);
    card.append(art(i?'mode'+i:'hero','','mode-art'),stack(el('b','',modes[id]),small(['Đấu cùng bạn bè','Bỏ phiếu kín','Vuốt tìm món chung','Tự tay gắp món'][i])),el('span','arrow','↗'));
    cards.append(card);
  }
  const grid=el('div','foods');
  const q=input('Tìm món hoặc tên địa phương…',search,'search',80);
  q.setAttribute('aria-label','Tìm món');
  const personal=options.smart&&data.tips;
  const more=muted('Xem thêm',()=>{limit+=24;redraw();});
  const count=small();
  count.setAttribute('aria-live','polite');
  let limit=24;
  const redraw=()=>{
    const needle=norm(search);
    const items=list.flatMap(d=>{
      if(!needle)return [d];
      const raw=byId(d.id);
      const names=options.local?regionalNames(raw,options.area):namesOf(raw);
      const match=names.some(n=>norm(n).includes(needle));
      if(!match&&!norm(raw.name).includes(needle)&&!Object.keys(raw.places||{}).some(n=>norm(n).includes(needle)))return [];
      const exact=displayDish(raw,options.area,search);
      return [options.local&&!names.includes(exact.name)?d:exact];
    });
    const sorted=personal?rank(items,profile(),lookup(options.area),options.weather,new Date().getHours()):items.map(d=>({d}));
    sorted.sort((a,b)=>Number(norm(b.d.name)===needle)-Number(norm(a.d.name)===needle)||Number(b.d.near)-Number(a.d.near));
    grid.replaceChildren(...sorted.slice(0,limit).map(({d,why})=>tile(d,needle?'':d.near?'Địa phương':why==='Đổi vị'?'':why)));
    more.hidden=items.length<=limit;
    more.textContent='Xem thêm '+Math.min(24,Math.max(0,items.length-limit))+' nhóm';
    count.textContent=items.length+' nhóm · Giá dự toán mỗi người';
    if(!items.length)grid.append(el('p','','Chưa có món phù hợp. Kiểm tra từ khóa, ngân sách hoặc món loại trừ.'),muted('Xóa bộ lọc',()=>{search='';updateFilters(defaults);}));
  };
  q.oninput=()=>{search=q.value;limit=24;redraw();};redraw();
  root.append(hero,el('div','intro',el('h2','','Chọn cách chơi'),linkBtn('Hướng dẫn chơi',()=>guide())),cards,
    el('div','intro',el('div','',el('h2','','Khám phá thực đơn'),count),q),grid,el('div','more',more));
  if(data.entries.some(e=>['news','event','article'].includes(e.type)))root.append(el('h2','','Chuyện nhà Cáo'),promotions(data.entries,['news','event','article']));
}
function explore(){
  const {ui,area}=areaInput(options.area);
  const q=input('Món hoặc tên quán',search);
  const output=stack();
  const draw=()=>{
    const at=area.value.trim(),region=lookup(at),needle=norm(q.value);
    const types=tab==='map'?['store','sponsor']:['deal','order','partner','ad'];
    const entries=data.entries.filter(e=>[e.title,e.detail,e.menuName,byId(e.dish)?.name].some(s=>s&&norm(s).includes(needle)));
    output.replaceChildren();
    if(tab==='map'){
      const dish=needle&&active().find(d=>!profile().avoid.includes(d.id)&&namesOf(d).some(n=>norm(n)===needle));
      const query=dish?displayDish(dish,at,q.value).name:q.value.trim()||'Quán ăn';
      output.append(maps(query,at),small('Kết quả tìm kiếm do Google Maps cung cấp. Hãy kiểm tra món và địa chỉ trước khi đi.'));
      if(dish){
        const selected=displayDish(dish,at,q.value);
        output.append(button('Đối chiếu quán · '+selected.name,()=>popup(selected.name,destinations(selected,at,data.entries))));
      }
      if(region&&!needle){
        const local=active().filter(d=>regionalNames(d,at).length&&!profile().avoid.includes(d.id));
        output.append(el('h3','','Khám phá '+at),el('div','foods',...local.map(d=>tile(displayDish(d,at),'',at))));
      }
      if(needle&&!dish){
        const found=active().filter(d=>!profile().avoid.includes(d.id)&&namesOf(d).some(n=>norm(n).includes(needle))).slice(0,12);
        if(found.length)output.append(el('div','foods',...found.map(d=>tile(displayDish(d,at,q.value),'',at))));
      }
      if(dish)return;
    }
    output.append(promotions(entries,types,at));
  };
  area.oninput=q.oninput=draw;
  draw();
  root.append(el('h1','',titles[tab]),el('div','panel stack',
    el('p','',tab==='map'?'Nhập tên món và khu vực. Google Maps chỉ mở khi bạn chọn liên kết.':'Ưu đãi còn hạn do quản trị viên đăng. Hãy kiểm tra điều kiện tại nơi bán.'),
    el('div','pair',ui,field('Từ khóa',q)),linkBtn('Lưu khu vực trên máy này',()=>{
      const a=area.value.trim();
      if(a&&!lookup(a))return message('Chọn tỉnh, thành trong danh sách. Tên đường có thể thêm khi tìm quán.');
      options.area=a;if(!a)options.local=false;write('prefs',options);message('Đã lưu khu vực.');
    })),output);
}
function auth(register=false){
  const name=input('Tên đăng nhập','','text',24), pass=input('Tối thiểu 12 ký tự','','password',128);
  pass.minLength=12;name.minLength=2;
  name.autocomplete='username';pass.autocomplete=register?'new-password':'current-password';name.required=pass.required=true;
  popup(register?'Tạo tài khoản':'Đăng nhập',submit(register?'Tạo tài khoản':'Đăng nhập',async()=>{
    await save({op:register?'register':'login',name:name.value,password:pass.value});
    close();play('enter');render();
  },field('Tên hiển thị',name),field('Mật khẩu',pass),small('Tài khoản thuộc máy chủ ANGIDAY này. Lịch sử khách được giữ riêng trên thiết bị.')),
  linkBtn(register?'Đã có tài khoản? Đăng nhập':'Tạo tài khoản mới',()=>auth(!register)));
}
function guestBox(){
  return el('div','panel stack',art('fox','','avatar'),el('h2','','Chào bạn!'),el('p','','Chơi ngay với tư cách khách. Đăng nhập để tạo hội, tích xu và lưu lịch sử trên máy chủ.'),
    row(button('Đăng nhập',()=>auth()),muted('Tạo tài khoản',()=>auth(true))));
}
async function action(b,announce=''){
  try{await save(b);close();render();if(announce)message(announce);}catch(e){explain(e);}
}
function contribute(help=false){
  const text=input(help?'Mô tả vấn đề':'Tên món','','text',help?240:48);text.required=true;
  const kind=select(kinds.slice(1),'food');
  const cost=input('Giá tham khảo',30000,'number');cost.min=1;cost.max=1000000;cost.required=true;
  popup(help?'Gửi hỗ trợ':'Đóng góp món',submit('Gửi duyệt',()=>action(help?{op:'help',text:text.value}:{op:'suggest',text:text.value,kind:kind.value,price:Number(cost.value)},'Đã gửi. Xem phản hồi ở Của tôi.'),
    field(help?'Nội dung, không gửi thông tin nhạy cảm':'Món đề xuất',text),...(help?[]:[field('Loại',kind),field('Giá (đ)',cost)])));
}
function account(){
  const p=profile();
  if(!data.user)root.append(guestBox());
  else{
    const face=el('div','face',art('fox','','avatar'),el('span','hat',hats[p.hat][0]));
    const shop=el('div','actions');
    hats.forEach(([icon,name,cost],i)=>{
      const b=muted(icon+' '+name+(i===p.hat?' ✓':p.inventory.includes(i)?' · Đeo':' · '+cost+' xu'),()=>{
        if(p.inventory.includes(i)||confirm('Đổi '+cost+' xu lấy '+name+'?'))action({op:'hat',item:i});
      });
      b.disabled=i===p.hat||(!p.inventory.includes(i)&&cost>p.coins);shop.append(b);
    });
    root.append(el('div',p.vip?'panel stack vip':'panel stack',face,el('h1','',p.name),...(p.vip?[small('VIP đến '+new Date(p.vipUntil).toLocaleString('vi-VN')+' · Ẩn quảng cáo và tài trợ')]:[]),el('strong','', 'Cấp '+(1+Math.floor(p.xp/50))+' · '+p.xp+' XP · '+p.coins+' xu · '+p.wins+' trận thắng'),
      small('Ghi nhận món đã ăn đầu tiên mỗi ngày được 10 xu. Chơi nhóm để nhận thêm xu và XP. Phụ kiện chỉ để trang trí.'),shop,
      row(muted('Đóng góp món',()=>contribute()),muted('Hỗ trợ',()=>contribute(true)),linkBtn('Đăng xuất',()=>action({op:'logout'})))));
    if(data.tickets.length)root.append(el('details','panel',el('summary','','Đóng góp & hỗ trợ'),...data.tickets.map(t=>el('p','',t.text+' · '+t.status))));
  }
  for(const [key,label] of [['fav','Món yêu thích'],['avoid','Đang loại trừ']]){
    const list=p[key].map(byId).filter(Boolean);
    root.append(el('h2','',label),list.length?el('div','foods',...list.map(d=>tile(d))):small('Chưa có món. Chạm một món trong thực đơn để thêm.'));
  }
  const log=stack();
  const category=select([['','Tất cả'],...Object.entries(logNames)],'');category.setAttribute('aria-label','Lọc lịch sử');
  function draw(){
    const lines=p.log.filter(h=>!category.value||category.value===h.kind).map(h=>el('div','line',el('b','',h.label||(h.ids||[h.id]).map(id=>byId(id)?.name||'Món đã ẩn').join(' · ')),
      small(logNames[h.kind]+' · '+new Date(h.at).toLocaleString('vi-VN'))));
    log.replaceChildren(...(lines.length?lines:[small('Chưa có lịch sử.')]));
  }
  category.onchange=draw;draw();
  root.append(el('div','intro',el('h2','','Lịch sử'),category),log,linkBtn('Xóa lịch sử',()=>{
    if(!confirm('Xóa toàn bộ lịch sử món của bạn?'))return;
    if(data.user)return action({op:'clear'});
    guest.log=[];write('guest',guest);render();
  }));
}
function schedule(c){
  const at=input('','','datetime-local');at.required=true;
  const which=select(['battle','vote','couple'].map(k=>[k,modes[k]]),'battle');
  popup('Hẹn cả hội',submit('Lưu lịch',()=>action({op:'plan',club:c.id,at:new Date(at.value).getTime(),mode:which.value}),
    field('Giờ trên thiết bị của bạn',at),field('Trò chơi',which),small('Phòng mở cho thành viên trong hai giờ kể từ lịch hẹn. Lưu lịch mới sẽ thay lịch cũ.')));
}
function clubs(){
  root.append(el('div','intro',el('h1','','Ăn cùng hội'),muted('Làm mới',async()=>{try{await reload();render();}catch(e){explain(e);}})),
    row(button('Tạo phòng ngay',()=>go('home','battle')),muted('Nhập mã phòng',()=>join())));
  if(!data.user)return root.append(guestBox());
  const title=input('Tên hội','','text',36),invite=input('Mã mời 16 ký tự','','text',16);
  title.required=invite.required=true;
  root.append(el('div','pair panel',submit('Tạo hội',()=>action({op:'club',title:title.value}),field('Hội mới',title)),
    submit('Gia nhập',()=>action({op:'joinClub',invite:invite.value.trim().toUpperCase()}),field('Mã mời hội',invite))));
  for(const c of data.clubs){
    const box=el('div','panel stack',el('h2','',c.title),small(c.members.length+' thành viên'));
    if(c.owner)box.append(row(el('b','code',c.invite),muted('Sao chép mã hội',()=>copy(c.invite)),linkBtn('Đổi mã',()=>action({op:'rotate',club:c.id})),button('Hẹn giờ',()=>schedule(c))));
    if(c.plan){
      const p=c.plan;
      box.append(el('b','',modes[p.mode]+' · '+new Date(p.at).toLocaleString('vi-VN')));
      if(Date.now()>=p.at && Date.now()<p.at+7200000)box.append(button('Vào phòng hẹn',async()=>{
        try{await client.enter('',{op:'create',club:c.id,mode:p.mode,name:data.user.name,filter:filter(),avoid:profile().avoid,recent:recent()});}
        catch(e){explain(e);}
      }));
      else box.append(small(Date.now()<p.at?'Bấm Làm mới khi tới giờ hẹn.':'Lịch đã qua.'));
      if(c.owner)box.append(linkBtn('Hủy lịch',()=>action({op:'cancel',club:c.id})));
    }
    box.append(el('h3','','Bảng xếp hạng · Thành tích chung của thành viên'));
    c.members.forEach((m,i)=>box.append(el('div','line',el('b','',(i+1)+'. '+hats[m.hat][0]+m.name+(m.vip?' ★':'')),small(m.wins+' thắng · '+m.xp+' XP'))));
    box.append(linkBtn('Rời hội',()=>{if(confirm('Rời hội và đổi mã mời? Hội trống sẽ bị xóa.'))action({op:'exit',club:c.id});}));
    root.append(box);
  }
}
function render(){
  if(client.mode())return;
  root.replaceChildren();
  for(const b of $('#nav').children)b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');
  if(mode)game();else if(tab==='home')home();else if(tab==='me')account();else if(tab==='club')clubs();else explore();
}
function route(){
  if(client.mode()){
    if(confirm('Rời phòng để chuyển trang? Nếu trận đang diễn ra, trận sẽ kết thúc cho cả nhóm.'))client.leave();
    else history.pushState(null,'','#home');
    return;
  }
  const [page,sub]=location.hash.slice(1).split('/');
  tab=Object.hasOwn(titles,page)?page:'home';mode=tab==='home'&&Object.hasOwn(modes,sub)?sub:'';
  search='';render();
  if(page==='join'&&/^[0-9A-F]{12}$/.test(sub))join(sub);
}
async function start(){
  await reload();
  client=roomClient(menu,()=>{go('home');reload().then(render).catch(explain);},hooks);
  saveSound();soundIcon();
  $('.brand').onclick=e=>{if(client.mode())e.preventDefault();};
  $('#audio').onclick=soundPanel;
  $('#help').onclick=()=>guide(client.mode()||mode);
  $('#join').onclick=()=>join();
  $('#popup').addEventListener('click',e=>{if(e.target===$('#popup') && e.clientX<e.target.getBoundingClientRect().left)close();});
  for(const b of $('#nav').children)b.onclick=async()=>{
    go(b.dataset.tab);
    try{await reload();if(!mode&&!client.mode()&&document.activeElement===b)render();}catch(e){explain(e);}
  };
  window.addEventListener('hashchange',route);
  document.addEventListener('click',e=>{if(e.target.closest('button'))play('tap');},true);
  route();
  if(!location.hash.startsWith('#join/'))await client.resume();
}
start().catch(e=>{explain(e);root.replaceChildren(el('h2','','Chưa tải được ANGIDAY'),button('Thử lại',()=>location.reload()));});
