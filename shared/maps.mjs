import { lookup,norm } from './explore.mjs';

export const validity=7*86400000;
const base='https://www.google.com/maps/';
function url(action,fields) {
  const u=new URL(action+'/',base);
  u.search=new URLSearchParams({api:'1',...fields});
  return u.href;
}
export function locationLabel(area) {
  const text=area.trim();
  if(!text)return '';
  const current=lookup(text)?.[0];
  if(!current)return text;
  if(['hochiminh','saigon','tphcm'].includes(norm(text)))return 'Thành phố Hồ Chí Minh';
  if(norm(current)===norm(text))return current;
  return lookup(text)[1].split(', ').find(a=>norm(a)===norm(text))||text;
}
export function searchURL(name,area='',detail='') {
  const loc=locationLabel(area);
  const place=detail.trim();
  return url('search',{query:[name.trim(),place,loc,loc||place?'Việt Nam':'gần đây'].filter(Boolean).join(', ')});
}
// Chỉ ghép đúng tên đã kiểm tra, đúng vùng tìm và đúng mã nhóm. Không suy diễn từ mô tả.
export function recentPlace(e,at=Date.now()) {
  return e.type==='store' && typeof e.placeId==='string' && /^[A-Za-z0-9_-]{12,255}$/.test(e.placeId)
    && !!e.address && !!e.menuName && !!e.dish && !!lookup(e.area)
    && Number.isSafeInteger(e.checked) && e.checked<=at && at<e.checked+validity && at<e.expires;
}
export function matches(entries,d,area,at=Date.now()) {
  if(!area||!lookup(area))return [];
  return entries.filter(e=>recentPlace(e,at) && e.dish===d.id && e.menuName===d.name &&
    locationLabel(e.area)===locationLabel(area));
}
export function routeURL(e,at=Date.now()) {
  if(!recentPlace(e,at))return null;
  return url('dir',{destination:[e.title,e.address,locationLabel(e.area),'Việt Nam'].join(', '),destination_place_id:e.placeId});
}

// Danh bạ trong đợt khảo sát. Chỉ hiện để tra cứu, không đưa vào bộ chỉ đường.
const references=[
  ["Bắc Ninh", "pho-bo", "Phở bò", "https://www.foody.vn/bac-ninh/pho-thuy-sinh-pho-bo-ga-tran-hung-dao.rdqi6o"],
  ["Bắc Ninh", "pho-ga", "Phở gà", "https://www.foody.vn/bac-ninh/pho-thuy-sinh-pho-bo-ga-tran-hung-dao.rdqi6o"],
  ["Phú Thọ", "bun-cha", "Bún chả", "https://www.foody.vn/phu-tho/tuan-hien-phu-tho-bun-cha-pho-bo"],
  ["Phú Thọ", "pho-bo", "Phở bò", "https://www.foody.vn/phu-tho/tuan-hien-phu-tho-bun-cha-pho-bo"],
  ["Thái Nguyên", "bun-bo", "Bún bò Huế", "https://www.foody.vn/thai-nguyen/minh-duc-bun-bo-hue-pho-bo"],
  ["Thái Nguyên", "pho-bo", "Phở bò", "https://www.foody.vn/thai-nguyen/minh-duc-bun-bo-hue-pho-bo"],
  ["Tuyên Quang", "pho-bo", "Phở bò", "https://www.foody.vn/tuyen-quang/co-khang-pho-bo-gia-truyen"],
  ["Lai Châu", "pho-ga", "Phở gà", "https://ministryofpho.com/vi/vn/lai-chau/restaurants/pho-ga-ta-lai-chau"],
  ["Lai Châu", "bun-bo", "Bún bò Huế", "https://toididau.net/place/nha-hang-an-com-bia-lau-nuong-an-sang-bun-bo-hue-bun-cha-ha-noi/10242"],
  ["Lai Châu", "bun-cha", "Bún chả", "https://toididau.net/place/nha-hang-an-com-bia-lau-nuong-an-sang-bun-bo-hue-bun-cha-ha-noi/10242"],
  ["Điện Biên", "bun-ca", "Bún cá", "https://www.foody.vn/dien-bien/chinh-nga-pho-bo-bun-cha-bun-ca"],
  ["Điện Biên", "bun-cha", "Bún chả", "https://www.foody.vn/dien-bien/chinh-nga-pho-bo-bun-cha-bun-ca"],
  ["Điện Biên", "pho-bo", "Phở bò", "https://www.foody.vn/dien-bien/chinh-nga-pho-bo-bun-cha-bun-ca"],
  ["Sơn La", "ag344", "Bún riêu cua", "https://restaurantguru.com/Quan-An-Sang-Bon-Bon-Thanh-pho-Son-La-2"],
  ["Sơn La", "bun-cha", "Bún chả", "https://restaurantguru.com/Quan-An-Sang-Bon-Bon-Thanh-pho-Son-La-2"],
  ["Sơn La", "pho-bo", "Phở bò", "https://restaurantguru.com/Quan-An-Sang-Bon-Bon-Thanh-pho-Son-La-2"],
  ["Thanh Hóa", "bun-cha", "Bún chả", "https://www.foody.vn/thanh-hoa/bun-cha-hang-than"],
  ["Hà Tĩnh", "pho-bo", "Phở bò", "https://www.foody.vn/ha-tinh/truong-gia-pho-bo-bun-do-trai"],
  ["Đồng Nai", "com-tam", "Cơm tấm", "https://www.foody.vn/dong-nai/quan-com-234-com-tam-bun-thit-nuong-phan-trung"],
  ["Đồng Nai", "ag346", "Bún thịt nướng", "https://www.foody.vn/dong-nai/quan-com-234-com-tam-bun-thit-nuong-phan-trung"],
  ["Đồng Nai", "bun-bo", "Bún bò Huế", "https://www.foody.vn/dong-nai/quan-ha-hieu-pho-bun-bo-hue-bo-kho-bui-van-hoa"]
];
export function referenceFor(d,area){
  return references.find(([a,id,n])=>locationLabel(area)===a&&d.id===id&&n===d.name)?.[3];
}
