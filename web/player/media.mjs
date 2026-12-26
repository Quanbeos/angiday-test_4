import {el,button,message} from '../common/ui.mjs';
import {request} from '../common/api.mjs';
export function read(key, fallback) {
  try {return JSON.parse(localStorage.getItem('agd-'+key))??fallback;} catch{return fallback;}
}
export function write(key,value) {
  try {localStorage.setItem('agd-'+key,JSON.stringify(value));} catch {message('Trình duyệt không cho lưu cài đặt.');}
}
export const sound=read('sound',{on:false,vol:45,reduce:false});
let active=[];
export function play(name) {
  if(!sound.on || !sound.vol || typeof Audio==='undefined') return;
  active=active.filter(a=>!a.ended);
  if(active.length>4) active.shift().pause();
  const a=new Audio('/assets/'+name+'.mp3');
  a.volume=sound.vol/100;
  active.push(a);
  a.play().catch(()=>{});
}
export function saveSound(){
  if(!sound.on) {for(const a of active) a.pause();active=[];}
  document.body.classList.toggle('still',!!sound.reduce);
  write('sound',sound);
}
export function art(name,alt='',cls='') {
  const img=el('img',cls);
  img.src='/assets/'+name+'.webp'; img.alt=alt; img.draggable=false;
  return img;
}
export function portrait(d,warrior=false) {
  if(d.art===undefined || d.art>=30) {
    const sig=Array.from(d.id).reduce((v,ch)=>(v*31+ch.codePointAt(0))%360,0);
    if(warrior){
      const sprite={rice:2,soup:0,porridge:10,sweet:11,bbq:5,hotpot:12,coffee:22,bread:1,tea:23,juice:29,dry:20,cake:14,sticky:8,salad:9,sea:19,bird:3,fast:17,snack:15};
      const image=art('warrior'+(sprite[d.family]??(sig%30)),'Chiến binh đại diện · '+d.name,'fighter');
      image.title=d.name+' · '+d.weapon;
      return image;
    }
    return el('span','fallback tint'+(sig%4),d.icon);
  }
  return art((warrior?'warrior':'dish')+d.art,d.name,warrior?'fighter':'food');
}
export async function copy(s) {
  try {await navigator.clipboard.writeText(s);message('Đã sao chép.');}
  catch {window.prompt('Sao chép nội dung này',s);}
}
export async function share(s) {
  if(!navigator.share) return copy(s);
  try {await navigator.share({title:'ANGIDAY',text:s});}
  catch(e){if(e.name!=='AbortError') await copy(s);}
}
export function invite(s) {
  const url=location.origin+'/#join/'+s.code;
  const panel=el('div','invite');
  const qr=button('Mã QR',async()=>{
    if(panel.childElementCount) return panel.replaceChildren();
    try {
      const matrix=await request('/api/qr',{op:'qr',code:s.code});
      const canvas=el('canvas');
      const k=7;
      canvas.width=canvas.height=(matrix.length+8)*k;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#000';
      matrix.forEach((r,y)=>r.forEach((dark,x)=>{if(dark)ctx.fillRect((x+4)*k,(y+4)*k,k,k);}));
      panel.replaceChildren(canvas);
    }catch{message('Chưa tạo được mã QR. Bạn có thể gửi mã phòng.');}
  },'quiet');
  return el('div','stack',el('div','actions',button('Mời bạn',()=>share('Vào ANGIDAY với mình! '+url),'quiet'),qr),panel,
    el('small','',location.hostname==='127.0.0.1'?'Bản cục bộ · Mở liên kết trong cửa sổ ẩn danh trên cùng máy để chơi cùng.':'Mời bạn mở liên kết trên thiết bị có thể truy cập máy chủ.'),
    el('small','','Hết hạn lúc '+new Date(s.expires).toLocaleTimeString('vi-VN')));
}
export async function poster(d) {
  try {
    const canvas=el('canvas');canvas.width=1080;canvas.height=1350;
    const ctx=canvas.getContext('2d');
    const bg=ctx.createLinearGradient(0,0,800,1300);
    bg.addColorStop(0,'#fff8e4');bg.addColorStop(1,'#ffbd51');
    ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
    ctx.textAlign='center';
    await document.fonts.ready;
    function text(label,y,size,color='#3c2017'){
      ctx.fillStyle=color;ctx.font='bold '+size+'px Nunito, sans-serif';ctx.fillText(label,540,y,965);
    }
    text('ANGIDAY',150,90,'#cf4009');text('Hôm nay ăn gì?',286,64);
    const img=art(d.art<30?'warrior'+d.art:'fox');
    await img.decode();ctx.drawImage(img,178,315,724,724);
    text(d.name,1150,110);text('Món đã lên  •  Hẹn nhau đi ăn!',1250,46);
    const link=el('a');link.download='ANGIDAY-'+d.id+'.png';link.href=canvas.toDataURL();link.click();
  } catch {message('Chưa tạo được ảnh. Hãy thử lại.');}
}
