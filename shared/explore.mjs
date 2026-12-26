// [địa phương, tên khác, món gợi ý tìm trên bản đồ, mã món trong kho nếu có]
export const regions = [
  ['Hà Nội','','Bún chả','bun-cha'],['TP.HCM','Hồ Chí Minh, Sài Gòn, Bình Dương, Bà Rịa - Vũng Tàu, Bà Rịa, Vũng Tàu','Cơm tấm','com-tam'],
  ['Đà Nẵng','Quảng Nam','Mì Quảng','mi-quang'],['Huế','Thừa Thiên Huế','Bún bò Huế','bun-bo'],
  ['Hải Phòng','Hải Dương','Bánh đa cua','banh-da-cua'],['Cần Thơ','Sóc Trăng, Hậu Giang','Bánh xèo','banh-xeo'],
  ['An Giang','Kiên Giang','Bún cá','bun-ca'],['Bắc Ninh','Bắc Giang','Bánh phu thê'],
  ['Cà Mau','Bạc Liêu','Bánh tằm cay'],['Cao Bằng','','Bánh cuốn','banh-cuon'],['Điện Biên','','Xôi nếp nương'],
  ['Đồng Nai','Bình Phước','Gỏi bưởi'],['Đồng Tháp','Tiền Giang','Hủ tiếu'],['Đắk Lắk','Phú Yên','Cà phê sữa đá','ca-phe'],
  ['Gia Lai','Bình Định','Phở khô'],['Hà Tĩnh','','Bánh bèo'],['Hưng Yên','Thái Bình','Bún thang'],
  ['Khánh Hòa','Ninh Thuận','Bún cá','bun-ca'],['Lai Châu','','Xôi tím'],['Lạng Sơn','','Phở chua'],
  ['Lào Cai','Yên Bái','Cơm lam'],['Lâm Đồng','Đắk Nông, Bình Thuận','Bánh tráng nướng'],
  ['Nghệ An','','Cháo lươn'],['Ninh Bình','Hà Nam, Nam Định','Cơm cháy'],['Phú Thọ','Vĩnh Phúc, Hòa Bình','Bánh tai'],
  ['Quảng Ngãi','Kon Tum','Don'],['Quảng Ninh','','Chả mực'],['Quảng Trị','Quảng Bình','Cháo canh'],
  ['Sơn La','','Cá nướng'],['Tây Ninh','Long An','Bánh tráng phơi sương'],['Thanh Hóa','','Chả tôm','cha-tom'],
  ['Thái Nguyên','Bắc Kạn','Trà xanh','tra-xanh'],['Tuyên Quang','Hà Giang','Bánh gai'],['Vĩnh Long','Bến Tre, Trà Vinh','Nước dừa','nuoc-dua']
];
export const norm = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ','d').replace(/[^a-z0-9]/g,'');
const regionIndex=new Map();
for(const a of regions)for(const n of [a[0],...a[1].split(', ')])if(n)regionIndex.set(norm(n),a);
export const lookup = text => typeof text==='string'?regionIndex.get(norm(text)):undefined;
export const hats = [
  ['','Khăn đỏ',0],['🌻','Nắng mai',10],['⭐','Siêu sao',20],['👑','Vương miện',40],['💎','Kim cương',80]
];
export const labels = { store:'Quán ăn', deal:'Ưu đãi', order:'Đặt món', partner:'Liên kết tiếp thị', sponsor:'Tài trợ', news:'Thông báo', event:'Sự kiện', ad:'Quảng cáo', article:'Góc bếp' };
export function rank(list,prefs,region,weather,hour) {
  const recent = prefs.log.filter(h=>h.kind==='ate').slice(0,5);
  return list.map(d=>{
    let points=0;
    const why=[];
    const plus=(n,reason)=>{ points+=n; why.push(reason); };
    if(d.near || (d.near===undefined && region?.[3]===d.id)) plus(6,'Gợi ý địa phương');
    if(prefs.fav.includes(d.id)) plus(4,'Bạn yêu thích');
    if(weather==='hot' && d.kind==='drink' && d.id!=='ca-cao') plus(3,'Giải nhiệt');
    if(weather==='cold' && ['pho-bo','pho-ga','bun-bo','ca-cao','chao-suon'].includes(d.id)) plus(3,'Ấm bụng');
    if(hour<10 && ['xoi-ga','banh-mi','banh-bao','pho-bo','ca-phe'].includes(d.id)) plus(2,'Bữa sáng');
    if(hour>=10 && hour<14 && d.id.startsWith('com-')) plus(2,'Bữa trưa');
    if(hour>=14 && hour<17 && d.kind==='drink') plus(2,'Giờ nghỉ');
    if(hour>=17 && d.kind==='food') plus(1,'Bữa tối');
    if(recent.some(h=>h.id===d.id)) points-=8;
    return {d,points,why:why[0]||'Đổi vị'};
  }).sort((a,b)=>b.points-a.points);
}
