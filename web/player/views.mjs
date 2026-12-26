import {matches,referenceFor,routeURL,searchURL,locationLabel} from '../../shared/maps.mjs';
import {namesOf,roles} from '../../shared/catalog.mjs';
import {$,el,button,message,price} from '../common/ui.mjs';
import {portrait,art,play,copy,poster,share} from './media.mjs';
import {recipes} from './recipes.mjs';
import {regions,labels,norm,lookup} from '../../shared/explore.mjs';
export const field=(name,input)=>el('label','field',name,input);
export const row=(...items)=>el('div','actions',...items);
export const stack=(...items)=>el('div','stack',...items);
export const small=(...items)=>el('small','',...items);
export const muted=(name,fn)=>button(name,fn,'quiet');
export const linkBtn=(name,fn)=>button(name,fn,'text-btn');
export function input(placeholder,value='',type='text',maxLength=80){
  return Object.assign(el('input'),{type,placeholder,value,maxLength});
}
export function select(options,val){
  const s=el('select');
  for(const [v,text] of options) s.add(new Option(text,v));
  s.value=val;return s;
}
export function checkbox(text,checked){
  const c=el('input');c.type='checkbox';c.checked=checked;
  return [el('label','check',c,text),c];
}
export function external(label,url){
  return Object.assign(el('a','quiet',label),{href:url,target:'_blank',rel:'noopener noreferrer'});
}
export function maps(d,area){
  return external('Tìm trên Google Maps ↗',searchURL(d,area));
}
export function destinations(d,area,entries) {
  const box=stack(),address=input('Phường, xã hoặc đường (nếu biết)','','text',80);
  const place=areaInput(area);
  const variant=select(namesOf(d).map(n=>[n,n]),d.name);
  const list=stack();
  function update(){
    const at=place.area.value.trim();
    const name=variant.value;
    const extra=address.value.trim();
    if(box.isConnected&&$('#dialog-title'))$('#dialog-title').textContent='Tìm quán · '+name;
    const matched=matches(entries,{...d,name},at).filter(e=>!extra||norm(e.address).includes(norm(extra)));
    list.replaceChildren();
    for(const e of matched){
      const direction=external('Chỉ đường đến '+e.title+' ↗','/go/place/'+e.id);
      direction.onclick=event=>{
        if(!routeURL(e)){event.preventDefault();update();message('Thông tin đã quá hạn. Hãy kiểm tra lại với quán.');}
      };
      list.append(el('div','panel stack',el('b','',e.title),el('p','',e.address+' · '+e.area),
        small('Quản trị viên đối chiếu '+name+' ngày '+new Date(e.checked).toLocaleDateString('vi-VN')),
        external('Xem nguồn thực đơn ↗',e.url),direction));
    }
    list.append(external('Tìm '+name+' trên Google Maps ↗',searchURL(name,at,extra)),
      small(matched.length?'Hãy hỏi quán còn món trước khi đi.':'Chưa có chi nhánh được đối chiếu cho món và khu vực này. Kiểm tra thực đơn trên Maps trước khi đi.'));
    const ref=!extra&&referenceFor({...d,name},at);
    if(ref)list.append(external('Xem quán từng ghi nhận món này ↗',ref),small('Nguồn danh bạ tham khảo, chưa xác nhận tình trạng bán hiện tại.'));
  }
  variant.onchange=place.area.oninput=address.oninput=update;
  box.append(...(variant.options.length>1?[field('Tên món khi tìm quán',variant)]:[]),place.ui,field('Thu hẹp tìm kiếm trên Maps',address),list);
  update();return box;
}
export function close(){ $('#popup').close(); }
export function popup(title,...children){
  const win=$('#popup');
  const h=el('h2','',title);h.id='dialog-title';
  const x=button('×',close,'circle');x.setAttribute('aria-label','Đóng');
  const alert=el('div','notice');alert.id='feedback';alert.setAttribute('role','status');
  win.replaceChildren(el('div','intro',h,x),...children,alert);
  if(!win.open) win.showModal();
  win.scrollTop=0;x.focus({preventScroll:true});
}
export function submit(name,fn,...elements){
  const btn=el('button','primary',name);
  const f=el('form','stack',...elements,btn);
  f.method='post';
  f.onsubmit=async e=>{
    e.preventDefault();
    if(btn.disabled)return;
    btn.disabled=true;
    try{await fn();}catch(err){message(err.status?err.message:'Không thể hoàn thành. Hãy thử lại.');}
    finally{btn.disabled=false;}
  };
  return f;
}
let areaSerial=0;
export function areaInput(value){
  const area=input('Tỉnh, thành hoặc tên cũ',value,'text',60);
  const dl=el('datalist');dl.id='areas-'+(++areaSerial);area.setAttribute('list',dl.id);
  regions.forEach(([n,old])=>[n,...old.split(', ').filter(Boolean)].forEach(v=>dl.append(new Option(n,v))));
  return {area,ui:stack(field('Khu vực',area),dl)};
}
export function promotions(entries,types,area='',dish=''){
  const a=lookup(area)?.[0]||area;
  const items=entries.filter(e=>types.includes(e.type) && e.expires>Date.now() && (!dish||e.dish===dish) &&
    (!a || !e.area || norm(locationLabel(e.area))===norm(locationLabel(area))));
  if(!items.length)return small('Chưa có thông tin phù hợp trong khu vực này.');
  const box=el('div','cards');
  for(const e of items){
    const card=el('article','panel stack',el('strong','tag',labels[e.type]+(e.area?' · '+e.area:'')),el('h3','',e.title),el('p','',e.detail),
      small('Đến '+new Date(e.expires).toLocaleDateString('vi-VN')));
    if(e.url)card.append(external(new URL(e.url).hostname+' ↗',e.url));
    if(e.type==='store')card.append(maps(e.title,e.area));
    if(e.type==='deal')card.append(muted('Sao chép ưu đãi',()=>copy(e.detail)));
    box.append(card);
  }
  return box;
}
export function recipe(d){
  popup('Vào bếp',portrait(d),el('h2','',d.name),el('p','',recipes[d.art]||'Món do cộng đồng đóng góp, chưa có hướng dẫn chế biến.'),
    small('Gợi ý làm món tại nhà. Kiểm tra nguyên liệu và cách nấu phù hợp với bạn.'),maps('Cửa hàng thực phẩm',''));
}
export function tools(d,profile,toggle,record,area,entries){
  const fav=muted('',()=>toggle('fav',d,fav));
  const avoid=linkBtn('',()=>toggle('avoid',d,avoid));
  fav.textContent=profile.fav.includes(d.id)?'♥ Đã thích':'♡ Yêu thích';
  avoid.textContent=profile.avoid.includes(d.id)?'Bỏ loại trừ':'Loại khỏi gợi ý';
  const ate=muted('Đã ăn món này',async()=>{
    if(await record(d,'ate')){ate.textContent='✓ Đã ghi nhận';ate.disabled=true;play('save');}
  });
  const where=()=>{
    const picker=destinations(d,area,entries);
    const w=$('#popup');
    if(w.open){
      const prev=[...w.childNodes],top=w.scrollTop;
      popup('Tìm quán · '+d.name,picker,linkBtn('← Trở lại món vừa chọn',()=>{w.replaceChildren(...prev);w.scrollTop=top;}));
    } else popup('Tìm quán · '+d.name,picker);
  };
  const style=roles[d.role]||'Món cộng đồng';
  const geo=Object.entries(d.places||{}).filter(([,names])=>names.includes(d.name)).map(([place])=>place);
  return stack(small([style,...(geo.length?['Ghi nhận tại '+geo.join(', ')]:[])].join(' · ')),
    row(button('Tìm quán gần bạn',where),ate),row(fav,...(recipes[d.art]&&(!d.group||d.group===d.name)?[muted('Cách làm',()=>recipe(d))]:[]),avoid),
    row(linkBtn('Tải ảnh',()=>poster(d)),linkBtn('Chia sẻ',()=>share('Hôm nay mình chọn '+d.name+' trên ANGIDAY!')),
    linkBtn('Đặt món & ưu đãi',()=>popup('Đặt '+d.name,promotions(entries.filter(e=>!e.menuName||e.menuName===d.name),['deal','order','partner'],area,d.id),
      small('Kiểm tra giá và thông tin giao hàng trên trang của bên bán.'),maps(d.name,area)))));
}
export function guide(mode) {
  const guides={
    box:['Hộp bí mật','Mở hộp để lấy một món bất kỳ. Khi có nhiều lựa chọn, lần mở kế tiếp tránh món vừa hiện.'],
    battle:['Đại chiến cả hội','Mỗi người chọn một chiến binh khác nhau rồi sẵn sàng. Đánh thắng Phá, Phá thắng Đỡ, Đỡ thắng Đánh. Mỗi đối thủ bạn thắng được 1 điểm, hiệp chính cuối nhân đôi. Bỏ lượt không ghi điểm. Nếu hòa, đấu tối đa 2 hiệp phụ rồi bốc thăm giữa những người dẫn đầu.'],
    vote:['Cả hội chọn món','Tối đa 8 món một lượt. Mỗi người gửi một phiếu kín. Khi đủ phiếu, các món hòa sẽ được bình chọn lại một lần. Nếu vẫn hòa, nhóm nhận danh sách đồng hạng.'],
    couple:['Cặp đôi ăn ý','Tối đa 12 món chung. Hai người vuốt phải để thích, trái để bỏ qua, hoặc nhấn nút. Chỉ món cả hai thích mới xuất hiện ở kết quả.'],
    claw:['Gắp món','Chạm món, dùng phím hoặc nút mũi tên để di chuyển. Mỗi khay tối đa 6 món. Gắp đúng món đang sáng. Đổi khay nếu muốn thử món khác.']
  };
  play('guide');
  if(guides[mode])return popup(guides[mode][0],el('p','',guides[mode][1]),button('Đã hiểu',close));
  popup('Ăn gì trong 3 bước?',art('fox','','avatar'),stack(
    el('b','','1. Đặt ngân sách và loại món cần tránh.'),
    el('b','','2. Chơi một mình hoặc mời bạn vào phòng.'),
    el('b','','3. Chốt món, tìm quán hoặc vào bếp.')),
    ...Object.entries(guides).map(([id,[title]])=>muted(title,()=>guide(id))),button('Bắt đầu',close));
}
