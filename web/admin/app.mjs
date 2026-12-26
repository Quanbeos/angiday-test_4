import { request } from '../common/api.mjs';
import { $, message, explain, el, button, price } from '../common/ui.mjs';
import { limits } from '../../shared/rules.mjs';

const login = $('#login');
const editor = $('#editor');
const call = body => request('/api/admin', body, key);
let key, revision, timer;
function lock() {
  clearTimeout(timer);
  key = null;
  $('#board').hidden=true;
  $('#work').replaceChildren();
  snapshot=null;
  editor.reset();
  editor.hidden = true;
  login.hidden = false;
}
function show(config) {
  if (!key) return;
  revision = config.revision;
  for (const [id, [min, max]] of Object.entries(limits)) {
    const input = editor.elements[id];
    Object.assign(input, { min, max, value: config.rules[id] });
  }
  $('#undo').disabled = !config.canUndo;
  $('#version').textContent = 'Phiên bản ' + revision;
  login.hidden = true;
  $('#board').hidden=false;
  editor.hidden=section!=='Luật chơi';
}
async function change(body) {
  try { show(await call(body)); message(); }
  catch (error) {
    if (error.status === 401) lock();
    explain(error);
  }
}
login.onsubmit = async event => {
  event.preventDefault();
  const oneTime = login.elements.key.value.trim();
  login.reset();
  try {
    const auth = await call({ op: 'login', key: oneTime });
    key = auth.session;
    timer = setTimeout(lock, Math.max(0, auth.expires - Date.now()));
    await change({ op: 'view' });
    if(key)await dashboard();
  } catch (error) { explain(error); }
};
editor.onsubmit = event => {
  event.preventDefault();
  const rules = Object.fromEntries([...new FormData(editor)].map(([k, v]) => [k, Number(v)]));
  change({ op: 'save', rules, revision });
};
$('#undo').onclick = () => change({ op: 'undo', revision });
$('#logout').onclick = async () => {
  try { await call({ op: 'logout' }); message('Đã đăng xuất. Khởi động lại máy chủ để lấy mã mới.'); }
  catch (error) { explain(error); }
  finally { lock(); }
};
window.addEventListener('pagehide', lock);

import {labels,hats,regions,norm} from '../../shared/explore.mjs';
const work=$('#work');
let snapshot,section='Tổng quan';
const item=(...children)=>el('div','line',...children);
const date=n=>new Date(n).toLocaleString('vi-VN');
const label=(name,control)=>el('label','',name,control);
function field(value='',maxLength=80,required=true,type='text'){
  return Object.assign(el('input'),{value,maxLength,required,type});
}
function form(name,action,...children){
  const submit=el('button','primary',name);
  const f=el('form','panel',...children,submit);
  f.method='post';
  f.onsubmit=async e=>{
    e.preventDefault();
    submit.disabled=true;
    try{await dashboard(action());}finally{submit.disabled=false;}
  };
  return f;
}
function postEditor(type){
  const title=field(),detail=field('',200),area=field('',60,false),url=field('',600,false,'url');
  const expiry=field('',32,true,'datetime-local');
  const dish=el('select');
  dish.add(new Option('Tất cả món',''));
  const query=field('',80,false,'search');
  query.placeholder='Tìm tên món hoặc biến thể';
  query.oninput=()=>{
    dish.length=1;
    for(const d of snapshot.menu){
      if(!snapshot.hidden.includes(d.id)&&[d.name,...(d.variants||[]),...(d.aliases||[])].some(n=>norm(n).includes(norm(query.value))))
        dish.add(new Option(d.name,d.id));
    }
    dish.value='';dish.onchange?.();
  };
  query.oninput();
  const more=[];
  const placeId=field('',255,false),address=field('',160,false),checked=field('',1,false,'checkbox');
  const menuName=el('select');
  if(type==='store'){
    const areas=el('datalist');areas.id='area-list';
    for(const [current,old] of regions)for(const a of [current,...old.split(', ').filter(Boolean)])areas.append(new Option(a,a));
    area.setAttribute('list',areas.id);
    dish.onchange=()=>{
      const d=snapshot.menu.find(x=>x.id===dish.value);
      menuName.replaceChildren(new Option('Chọn tên đã kiểm tra',''));
      if(d)for(const n of new Set([d.name,...(d.variants||[]),...(d.aliases||[])]))menuName.add(new Option(n,n));
    };
    dish.onchange();
    more.push(areas,el('details','',el('summary','','Bật chỉ đường cho món tại quán đã đối chiếu'),
      el('small','','Nhập tỉnh, tên chi nhánh, món và URL thực đơn ở trên. Xác nhận lại sau 7 ngày hoặc khi hết hạn.'),
      label('Món trong thực đơn',menuName),label('Địa chỉ đường, phường / xã',address),label('Google Place ID',placeId),
      Object.assign(el('a','text-btn','Tra mã địa điểm trên Google ↗'),{href:'https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder',target:'_blank',rel:'noopener noreferrer'}),
      label('Tôi vừa kiểm tra món và vị trí chi nhánh',checked)));
  }
  return form('Đăng '+labels[type].toLowerCase(),()=>({op:'entry',type,title:title.value,detail:detail.value,area:area.value,url:url.value,
    expires:new Date(expiry.value).getTime(),dish:dish.value,placeId:placeId.value.trim(),address:address.value.trim(),checked:checked.checked,menuName:menuName.value}),label('Tiêu đề',title),label('Nội dung hoặc mã ưu đãi',detail),label('Khu vực, có thể bỏ trống',area),
    label('Lọc danh mục',query),label('Món liên quan',dish),label('Liên kết HTTPS đã kiểm tra, nếu có',url),label('Thời điểm hết hạn',expiry),...more);
}
function review(t){
  const ask=t.type==='help';
  if(t.status!=='Đang chờ')return item(t.text,el('small','',t.status));
  const answer=field('',ask?180:32);
  return form(ask?'Gửi trả lời':'Duyệt và đăng món',()=>({op:'review',approve:true,id:t.id,answer:answer.value,weapon:answer.value}),
    el('b','',t.text+(ask?'':' · '+price(t.price))),label(ask?'Phản hồi':'Vũ khí trang trí',answer),
    button('Từ chối',()=>dashboard({op:'review',id:t.id,approve:false}),'quiet'));
}
function paint(){
  const s=snapshot;
  if(!s)return;
  const entries=Object.entries(labels);
  const current=entries.find(([,n])=>n===section)?.[0];
  const names=s.role==='monitor'?['Tổng quan','Phòng','Quyền truy cập']:['Tổng quan','Cài đặt','Tài khoản','Kho món','Chiến binh','Luật chơi','Phòng','Hội bạn','Cáo & phụ kiện','Góp món','Hỗ trợ',...Object.values(labels),'Đổi xu','Nhật ký','Quyền truy cập','Hệ thống','VIP & doanh thu'];
  $('#tabs').replaceChildren(...names.map(n=>button(n,()=>{section=n;paint();},n===section?'primary':'quiet')));
  work.replaceChildren(el('h2','',section));
  editor.hidden=section!=='Luật chơi';
  if(current){
    work.append(postEditor(current));
    for(const e of s.entries.filter(v=>v.type===current)){
      work.append(item(el('b','',e.title),e.detail,...(e.checked?[el('small','',e.menuName+' · '+e.address+' · '+e.area+' · Đã đối chiếu '+date(e.checked))]:[]),el('small','',date(e.expires)+(Date.now()>=e.expires?' · Đã hết hạn':'')),
        button('Gỡ',()=>{if(confirm('Gỡ nội dung này?'))dashboard({op:'remove',id:e.id});},'quiet')));
    }
    return;
  }
  switch(section){
    case 'Tổng quan':
      if (s.role === 'monitor') {
        const c = s.counts;
        work.append(item('Giám sát · Chỉ xem số liệu tổng hợp'),
          item('Tài khoản',String(c.users)),item('Món đang mở',String(c.menu)),
          item('Hội bạn',String(c.clubs)),item('Phòng đang lưu',String(s.rooms.length)),
          item('Yêu cầu đang chờ',String(c.pending)),item('Nội dung còn hạn',String(c.entries)));
        break;
      }
      work.append(...[['Tài khoản',s.users.length],['Món đang mở',s.menu.length-s.hidden.length],['Hội bạn',s.clubs.length],
        ['Phòng trong bộ nhớ',s.rooms.length],['Yêu cầu đang chờ',s.inbox.filter(t=>t.status==='Đang chờ').length],
        ['Nội dung còn hạn',s.entries.filter(e=>e.expires>Date.now()).length]].map(([title,value])=>item(title,el('b','',String(value)))));
      break;
    case 'Cài đặt': {
      const heading=field(s.title,90),tips=field('',1,false,'checkbox');tips.checked=s.tips;
      work.append(form('Lưu cài đặt',()=>({op:'site',title:heading.value,tips:tips.checked}),label('Thông điệp trang chủ',heading),label('Cho phép gợi ý theo quy tắc',tips)));break;
    }
    case 'Tài khoản':for(const u of s.users)work.append(item(u.name,u.xp+' XP',
      button(u.blocked?'Mở tài khoản':'Khóa tài khoản',()=>{if(confirm('Đổi trạng thái tài khoản '+u.name+'?'))dashboard({op:'block',id:u.id});},'quiet')));break;
    case 'Kho món':case 'Chiến binh':{
      const query=field('',80,false,'search'),results=el('div','stack');
      query.placeholder='Tên nhóm, tên địa phương hoặc mã món';
      query.oninput=()=>{results.replaceChildren();
      for(const d of s.menu.filter(d=>[d.name,d.id,...(d.variants||[]),...(d.aliases||[])].some(n=>norm(n).includes(norm(query.value)))))
        results.append(item(d.icon+' '+d.name,section==='Kho món'?price(d.price):d.weapon,
      button(s.hidden.includes(d.id)?'Hiện lại':'Ẩn khi chơi mới',()=>dashboard({op:'hide',id:d.id}),'quiet')));};query.oninput();work.append(query,results);break;}
    case 'Hội bạn':for(const c of s.clubs)work.append(item(c.title,c.size+' thành viên',c.plan?date(c.plan.at):'Chưa hẹn'));break;
    case 'Phòng':for(const r of s.rooms)work.append(item(r.mode,r.phase,r.count+' người','Đến '+date(r.expires)));break;
    case 'Cáo & phụ kiện':for(const [icon,name,cost] of hats)work.append(item(icon+' '+name,cost+' xu'));break;
    case 'Góp món':case 'Hỗ trợ':for(const t of s.inbox.filter(t=>t.type===(section==='Hỗ trợ'?'help':'suggest')))work.append(review(t));break;
    case 'Nhật ký':for(const a of s.audit)work.append(item(date(a.at),a.op,a.subject||''));break;
    case 'Đổi xu':for(const l of s.ledger)work.append(item(date(l.at),l.name,hats[l.item][1],l.cost+' xu'));break;
    case 'Quyền truy cập':work.append(item(s.role==='monitor'?'Chỉ xem tổng quan và phòng. Phiên 15 phút.':'Chủ hệ thống · Xác thực hai lớp khi khởi động · Phiên 15 phút.'));break;
    case 'Hệ thống':work.append(item('ANGIDAY 0.4.0 · Lưu cục bộ trong .local/angiday.sqlite. Tắt máy chủ trước khi sao lưu.'));break;
    case 'VIP & doanh thu': {
      work.append(item('VIP có viền ảnh và ẩn quảng cáo, tài trợ. Còn hạn thì cộng tiếp, hết hạn thì tính từ lúc lưu. Chưa kết nối thanh toán hoặc đối soát. Xu không quy đổi thành tiền.'));
      for(const u of s.users) {
        const days=el('select');
        for(const n of [7,30,90,0])days.add(new Option(n?n+' ngày':'Thu hồi',n));
        const btn=button('Cập nhật',()=>{if(confirm((Number(days.value) ? 'Cộng '+days.value+' ngày VIP cho ' : 'Thu hồi VIP của ')+u.name+'?'))dashboard({op:'vip',id:u.id,days:Number(days.value)});},'quiet');
        work.append(item(u.name,u.vip?'Hết hạn '+date(u.vipUntil):'Thành viên',label('Thời hạn',days),btn));
      }
      break;
    }
  }
  if(work.childElementCount===1 && editor.hidden)work.append(el('small','','Chưa có dữ liệu.'));
}
async function dashboard(body={op:'dashboard'}){
  try{
    const payload = body.op === 'dashboard' ? body : { ...body, adminRevision: snapshot.adminRevision };
    const fresh = await call(payload);
    if (snapshot && fresh.adminRevision < snapshot.adminRevision) return;
    if(key){snapshot=fresh;paint();message();}
  }catch(e){if(e.status===401)lock();explain(e);}
}
$('#refresh').onclick=async()=>{await change({op:'view'});if(key)await dashboard();};
