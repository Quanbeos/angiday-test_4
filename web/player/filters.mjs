import {el,button} from '../common/ui.mjs';
import {meals,tastes,budgets,defaults,candidates,validFilter} from '../../shared/catalog.mjs';
import {regions,norm} from '../../shared/explore.mjs';
import {field,small,select,checkbox,input,submit,close,popup,linkBtn} from './views.mjs';

export function filterOf(prefs){
  return Object.fromEntries(Object.keys(defaults).map(k=>[k,prefs[k]??defaults[k]]));
}
export function normalize(prefs){
  const v={...defaults,smart:true,weather:'',...prefs};
  if(!validFilter(filterOf(v)))Object.assign(v,defaults);
  return v;
}
function province(value) {
  const current=regions.map(r=>r[0]).sort((a,b)=>a.localeCompare(b,'vi'));
  const old=regions.flatMap(r=>r[1].split(', ').filter(Boolean)).sort((a,b)=>a.localeCompare(b,'vi'));
  const area=select([['','Tỉnh thành']],'');
  for(const [label,items] of [['34 tỉnh, thành phố',current],['Tên cũ và tên khác',old]]){
    const g=el('optgroup');g.label=label;
    for(const name of items)g.append(new Option(name,name));
    area.append(g);
  }
  area.value=[...current,...old].find(a=>norm(a)===norm(value))||'';
  return area;
}
const paths={
  meal:['M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5','M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z'],
  budget:['M3 8h17v13H5a2 2 0 0 1-2-2V7a2 2 0 0 1 1.5-2L16 2l1 3','M21 12h-5a2 2 0 0 0 0 4h5z'],
  taste:['M3 5h3m4 0h11M3 12h10m4 0h4M3 19h4m4 0h10','M10 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM11 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'],
  area:['M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z','M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'],
  gift:['M2 9h20v4H2zM4 13v9h16v-9M12 9v13M12 9Q3 9 5 4C7 0 12 6 12 9ZM12 9Q21 9 19 4C17 0 12 6 12 9Z']
};
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  for(const d of paths[name]){
    const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);
  }
  return svg;
}
export function openButton(fn){
  const b=button('',fn,'open-gift primary');b.append(icon('gift'),'Mở hộp ngay');return b;
}
export function ribbon(p,commit){
  const box=el('div','ribbon');
  const range=p.min+':'+p.budget;
  const prices=[...budgets];
  if(!prices.some(([value])=>value===range))prices.push([range,'Mức tùy chọn']);
  const slots=[
    ['meal','Bữa ăn',select(Object.entries(meals),p.meal)],
    ['budget','Ngân sách',select(prices,range)],
    ['taste','Khẩu vị',select(Object.entries(tastes),p.taste)],
    ['area','Tỉnh thành',province(p.area)]
  ];
  for(const [key,title,s] of slots){
    s.setAttribute('aria-label',title);s.dataset.filter=key;
    const label=el('label','slot '+key,icon(key),s);
    s.onchange=()=>{
      if(key==='budget'){
        const [min,budget]=s.value.split(':').map(Number);
        commit({min,budget});
      }else if(key==='area')commit({area:s.value,local:!!s.value&&p.local});
      else if(key==='meal')commit({meal:s.value,kind:'all'});
      else commit({[key]:s.value});
      document.querySelector('[data-filter="'+key+'"]')?.focus({preventScroll:true});
    };
    box.append(label);
  }
  return box;
}
export function moreFilters(p,menu,excluded,allowTips,commit){
  const meal=select(Object.entries(meals),p.meal);
  const taste=select(Object.entries(tastes),p.taste);
  const kind=select([['all','Ăn & uống'],['food','Món ăn'],['drink','Đồ uống']],p.kind);
  const min=input('0',p.min,'number'),max=input('0',p.budget,'number');
  for(const n of [min,max]){n.min=0;n.max=1000000;n.required=true;}
  const area=province(p.area);
  const weather=select([['','Không chọn'],['hot','Trời nóng'],['cold','Trời lạnh']],p.weather);
  const [label,smart]=checkbox('Ưu tiên theo giờ, thời tiết và món yêu thích',p.smart);
  const [region,local]=checkbox('Chỉ lấy món ghi nhận ở địa bàn này',p.local);
  const total=small();
  const value=()=>({kind:kind.value,meal:meal.value,taste:taste.value,min:Number(min.value),budget:Number(max.value),area:area.value,local:local.checked});
  const preview=()=>{
    local.disabled=!area.value;
    if(local.disabled)local.checked=false;
    const f=value();
    max.setCustomValidity(validFilter(f)?'':'Mức tối đa phải từ mức tối thiểu trở lên hoặc bằng 0.');
    total.textContent=candidates(menu,f,excluded).length+' nhóm phù hợp. Giá là dự toán mỗi người. Hỏi quán về thành phần và giá thực tế.';
  };
  for(const c of [meal,taste,kind,min,max,area,local])c.oninput=c.onchange=preview;
  preview();
  const reset=()=>{close();commit({...defaults,weather:'',smart:true});};
  popup('Bộ lọc món',submit('Áp dụng',()=>{
    close();commit({...value(),weather:weather.value,smart:smart.checked});
  },el('div','pair',field('Bữa ăn',meal),field('Khẩu vị',taste)),field('Loại món',kind),
  el('div','pair',field('Từ (đ)',min),field('Đến (đ) · 0 là bất kỳ',max)),field('Tỉnh, thành',area),region,
  small('Mặc định ưu tiên món địa phương khi chơi. Việc ghi nhận món theo vùng chưa xác nhận có quán gần bạn.'),
  ...(allowTips?[field('Thời tiết',weather),label]:[]),total),linkBtn('Đặt lại bộ lọc',reset));
}
