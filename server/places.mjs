import {requireThat,Problem} from './security.mjs';
import {norm,lookup} from '../shared/explore.mjs';
import {locationLabel} from '../shared/maps.mjs';

// Kiểm tra bổ sung theo yêu cầu quản trị. Chỉ gửi mã địa điểm tới Google.
// Trạng thái hoạt động của địa điểm không xác nhận thực đơn hoặc giờ mở cửa.
export async function checkPlace(entry,key,fetcher=fetch) {
  requireThat(typeof entry.placeId==='string'&&/^[A-Za-z0-9_-]{12,255}$/.test(entry.placeId));
  requireThat(typeof entry.address==='string'&&entry.address.trim().length>=6 &&
    typeof entry.title==='string'&&entry.title.trim().length>=2 && lookup(entry.area) &&
    entry.checked===true && entry.menuName && entry.dish && entry.url,400,'Kiểm tra lại thông tin chi nhánh, món và nguồn.');
  let place;
  try {
    const res=await fetcher('https://places.googleapis.com/v1/places/'+entry.placeId+'?languageCode=vi',{
      redirect:'error',signal:AbortSignal.timeout(3600),
      headers:{'X-Goog-Api-Key':key,'X-Goog-FieldMask':'id,displayName,formattedAddress,businessStatus,addressComponents'}
    });
    if(!res.ok)throw Error();
    place=await res.json();
  }catch{
    throw new Problem(502,'Chưa kiểm tra được Google Places. Kiểm tra mã, cấu hình và kết nối.');
  }
  requireThat(place?.id===entry.placeId&&place.businessStatus==='OPERATIONAL'&&
    place.addressComponents?.some(c=>c.types?.includes('country')&&c.shortText==='VN'),
    409,'Không khớp mã, quốc gia hoặc tình trạng hoạt động của chi nhánh.');
  const addr=norm(place.formattedAddress||'');
  const match=norm(entry.address);
  requireThat(norm(place.displayName?.text||'')===norm(entry.title)&&norm(entry.title).length>1&&match.length>=5&&addr.includes(match)&&
    [entry.area,locationLabel(entry.area)].some(a=>addr.includes(norm(a))),409,
    'Tên, địa chỉ hoặc tỉnh thành không trùng với Google Places. Chưa lưu địa điểm.');
}
