import { exact } from './rules.mjs';
import { lookup, norm } from './explore.mjs';

export const meals = {any:'Tất cả món',main:'Suất riêng',morning:'Ăn sáng',lunch:'Ăn trưa',dinner:'Ăn tối',late:'Ăn khuya',group:'Ăn chung',side:'Ăn kèm cơm',snack:'Ăn vặt',drink:'Đồ uống'};
export const tastes = {any:'Khẩu vị',veg:'Món chay',soup:'Món nước',dry:'Món khô',spicy:'Vị cay',sweet:'Ngọt',light:'Rau & cuốn',grill:'Món nướng'};
export const roles = {n:'Suất riêng',m:'Ăn kèm cơm',h:'Ăn chung',v:'Ăn nhẹ / quà',u:'Đồ uống'};
export const defaults = {kind:'all',budget:0,min:0,meal:'any',taste:'any',area:'',local:false};
export const budgets=[['0:0','Mọi mức giá'],['0:29999','Dưới 30k'],['30000:50000','30k – 50k'],['50001:80000','Trên 50k – 80k'],['80001:0','Trên 80k']];
const text = s=>typeof s==='string' && s.length<=80 && !!s.trim();
const strings = v=>Array.isArray(v) && v.every(text) && new Set(v).size===v.length;
export const namesOf = d=>[...new Set([d.name,...(d.group?[d.group]:[]),...(d.variants||[]),...(d.aliases||[])])];
export function validateMenu(menu) {
  if(!Array.isArray(menu)||!menu.length)throw new Error('Kho món trống');
  const ids = new Set();
  for (const d of menu) {
    const keys=['id','name','kind','price','icon','weapon'];
    const full=exact(d,[...keys,'role','meals','tastes','family','variants','aliases','places','priority']);
    if (!(full||exact(d,keys)) || !text(d.id) || !/^[a-z0-9-]{2,40}$/.test(d.id) ||
      ids.has(d.id) || !['food','drink'].includes(d.kind) || !Number.isSafeInteger(d.price) ||
      d.price<=0 || d.price>1000000 || ![d.name,d.icon,d.weapon].every(text))
      throw new Error('Hồ sơ món trùng hoặc không hợp lệ');
    if(full && (!Object.hasOwn(roles,d.role) || (d.role==='u')!==(d.kind==='drink') ||
      !text(d.family) || !strings(d.variants) || !d.variants.length || !strings(d.aliases) ||
      !strings(d.meals) || !d.meals.length || d.meals.some(m=>!Object.hasOwn(meals,m)) ||
      !strings(d.tastes) || d.tastes.some(t=>!Object.hasOwn(tastes,t)) ||
      (d.priority!==''&&!d.variants.includes(d.priority)) ||
      !d.places || typeof d.places!=='object' || Array.isArray(d.places) ||
      Object.entries(d.places).some(([a,v])=>!lookup(a)||!strings(v)||!v.length||!v.every(n=>d.variants.includes(n)))))
      throw new Error('Sai dữ liệu phân loại '+d.id);
    ids.add(d.id);
  }
  return menu;
}

// Quy tắc 0.2 vẫn nhận hai trường dùng trong phòng hẹn cũ.
export function validFilter(f) {
  if(!exact(f,['kind','budget'])&&!exact(f,Object.keys(defaults)))return false;
  const v={...defaults,...f};
  return ['all','food','drink'].includes(v.kind) && [v.min,v.budget].every(n=>Number.isInteger(n)&&n>=0&&n<=1000000)
    && (!v.budget||v.min<=v.budget) && typeof v.meal==='string' && Object.hasOwn(meals,v.meal)
    && typeof v.taste==='string' && Object.hasOwn(tastes,v.taste) && typeof v.local==='boolean'
    && typeof v.area==='string' && v.area.length<=60 && (v.area?!!lookup(v.area):!v.local);
}
export function regionalNames(d,area) {
  if(!area||!d.places)return [];
  const region=lookup(area);
  if(!region)return [];
  const name=region[0],raw=norm(area);
  const sub=({'baria':'Bà Rịa - Vũng Tàu','vungtau':'Bà Rịa - Vũng Tàu'})[raw] ||
    region[1].split(', ').find(s=>norm(s)===raw);
  const broad=!sub || ['hochiminh','saigon','thuathienhue'].includes(raw);
  return Object.entries(d.places).filter(([place])=>broad?lookup(place)?.[0]===name:norm(place)===norm(sub))
    .flatMap(([,values])=>values);
}
export function displayDish(d,area='',query='') {
  const local=regionalNames(d,area), needle=norm(query);
  const labels=[...new Set([...local,...namesOf(d)])];
  const match=needle && (labels.find(n=>norm(n)===needle)||labels.find(n=>norm(n).includes(needle)));
  const chosen=match||local[0]||(d.variants?.includes(d.name)?d.name:d.priority||d.variants?.[0])||d.name;
  return {...d,group:d.name,name:chosen,near:!!local.length};
}
export function candidates(menu,filter,excluded=[]) {
  if(!validFilter(filter))return [];
  const f={...defaults,...filter},avoid=new Set(excluded);
  return menu.filter(d=>!avoid.has(d.id) && (f.kind==='all'||d.kind===f.kind)
    && d.price>=f.min && (!f.budget||d.price<=f.budget)
    && (f.meal==='any'||d.meals?.includes(f.meal)||(f.meal==='drink'&&d.kind==='drink'))
    && (f.taste==='any'||d.tastes?.includes(f.taste))
    && (!f.local||regionalNames(d,f.area).length));
}
export function draw(list,previous,random=Math.random) {
  const options=list.length>1?list.filter(d=>d.id!==previous):list;
  return options[Math.floor(random()*options.length)]??null;
}
export function pastMeals(log) {
  return log.filter(row=>row.kind==='ate').slice(0,5).map(row=>row.id);
}
// Chọn không hoàn lại. Cho phép quay lại một món gần đây khi đã hết món khác.
export function sample(items,limit,skip=[],random=Math.random) {
  const past=new Set(skip);
  const bags=[[],[],[],[]];
  for(const d of items)bags[(past.has(d.id)?2:0)+(d.near?0:1)].push(d);
  const out=[];
  while(out.length<limit){
    const i=bags[0].length||bags[1].length?0:2;
    if(!bags[i].length&&!bags[i+1].length)break;
    const pool=bags[i].length && (!bags[i+1].length || random()<0.6)?bags[i]:bags[i+1];
    out.push(pool.splice(Math.floor(random()*pool.length),1)[0]);
  }
  return out;
}
