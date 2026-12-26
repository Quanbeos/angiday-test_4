import { legacyFile } from './legacy.mjs';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { requireThat as check, token } from './security.mjs';
import { lookup, hats, labels, norm } from '../shared/explore.mjs';
import { validRules } from '../shared/rules.mjs';
import { validateMenu,namesOf } from '../shared/catalog.mjs';

const secret = () => randomBytes(8).toString('hex').toUpperCase();
const clean = (s,n=90) => {
  check(typeof s==='string' && s.trim().length && s.length<=n && !/[\p{Cc}\p{Cf}<>]/u.test(s),400,'Kiểm tra độ dài và ký tự đã nhập.');
  return s.trim().normalize('NFC');
};
const derive = (pass,salt) => promisify(scrypt)(pass,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
const need = value => check(value,404,'Không tìm thấy dữ liệu.');
const authorized = value => check(value,403,'Bạn không có quyền thực hiện thao tác này.');
const quota = (list,n) => check(list.length<n,409,'Đã đạt giới hạn lưu trữ. Hãy dọn bớt dữ liệu.');

const cutoff = (a,n) => a.splice(n);
const profile = () => ({fav:[],avoid:[],log:[],xp:0,wins:0,hat:0,inventory:[0],coins:0});
export function store(base,rules,file,now=Date.now) {
  const repository = typeof file === 'string' ? legacyFile(file) : file;
  let data = repository?.initial ??
    {format:1,rules,revision:1,users:[],clubs:[],entries:[],inbox:[],extras:[],hidden:[],audit:[],ledger:[],title:'Món nào thắng, cả hội ăn món đó!',tips:true};
  if(data.format!==1 || !validRules(data.rules)) throw Error('Không đọc được phiên bản dữ liệu.');
  data.adminRevision ??= 0;
  if (!Number.isSafeInteger(data.adminRevision) || data.adminRevision < 0) {
    throw Error('Phiên bản quản trị không hợp lệ.');
  }
  const menu = validateMenu([...base,...data.extras]);
  const publicUser=u=>({name:u.name,xp:u.xp,wins:u.wins,hat:u.hat,vip:(u.vipUntil||0)>now()});
  const sessions = new Map();
  function mutate(fn) {
    const next = structuredClone(data);
    const value = fn(next);
    repository?.save(next);
    data = next;
    return value;
  }
  function actor(key) {
    const s=sessions.get(key);
    if (s && s.until <= now()) sessions.delete(key);
    return s && now()<s.until ? data.users.find(u=>u.id===s.id && !u.blocked)?.id : undefined;
  }
  const available = () => menu.filter(d=>!data.hidden.includes(d.id));
  function view(id) {
    const user=data.users.find(u=>u.id===id && !u.blocked);
    const clubs=user ? data.clubs.filter(c=>c.members.includes(id)).map(c=>({
      id:c.id, title:c.title,owner:c.members[0]===id,invite:c.members[0]===id?c.invite:undefined,plan:c.plan,
      members:data.users.filter(u=>c.members.includes(u.id)).map(publicUser).sort((a,b)=>b.wins-a.wins || b.xp-a.xp)
    })) : [];
    return {user:user?{...publicUser(user),vipUntil:user.vipUntil,inventory:user.inventory,coins:user.coins,fav:user.fav,avoid:user.avoid,log:user.log}:null,
      clubs,entries:data.entries.filter(e=>e.expires>now() && !(user?.vipUntil>now() && ['ad','sponsor'].includes(e.type))),title:data.title,tips:data.tips,hidden:data.hidden,rules:data.rules,
      tickets:user?data.inbox.filter(t=>t.by===id).map(t=>({text:t.text,status:t.status})):[]};
  }
  let busy=0;
  async function account(b,key,setCookie) {
    if(b.op==='logout') {
      sessions.delete(key);
      setCookie('');
      return view();
    }
    if(b.op==='register'||b.op==='login') {
      const name=clean(b.name,24);
      check(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{1,23}$/u.test(name),400,'Tên 2–24 ký tự, bắt đầu bằng chữ hoặc số.');
      check(typeof b.password==='string' && b.password.isWellFormed() && b.password.length>=12 && b.password.length<=128,400,'Mật khẩu cần 12–128 ký tự.');
      check(busy<3,429,'Hãy thử lại sau ít giây.');
      const find = d => d.users.find(u=>u.name.toLowerCase()===name.toLowerCase());
      const user=find(data);
      const salt=user?.salt??token();
      busy++;
      let hash;
      try { hash=await derive(b.password,salt); } finally { busy--; }
      let id=user?.id;
      if(b.op==='register') {
        id=secret();
        mutate(d=>{
          check(!find(d),409,'Tên đã được sử dụng.');
          quota(d.users,1000);
          d.users.push({id,name,salt,hash:hash.toString('base64'),...profile()});
        });
      } else check(user && !find(data)?.blocked && timingSafeEqual(hash,Buffer.from(user.hash,'base64')),401,'Tên hoặc mật khẩu chưa đúng.');
      for(const [k,v] of sessions) if(v.until<=now()) sessions.delete(k);
      sessions.delete(key);
      // Map iteration preserves issue order. Evict the oldest session first.
      const existing = [...sessions].filter(([, session]) => session.id === id);
      while (existing.length >= 5) sessions.delete(existing.shift()[0]);
      const next=token();
      sessions.set(next,{id,until:now()+86400000});
      setCookie(next);
      return view(id);
    }
    const id=actor(key);
    check(id,401,'Vui lòng đăng nhập lại.');
    mutate(d=>{
      const u=d.users.find(u=>u.id===id);
      const club=d.clubs.find(c=>c.id===b.club && c.members.includes(id));
      const dish=available().find(v=>v.id===b.id);
      switch(b.op) {
        case 'fav': case 'avoid': {
          need(menu.some(v=>v.id===b.id));
          const list=u[b.op];
          if(list.includes(b.id)) list.splice(list.indexOf(b.id),1);
          else list.push(b.id);
          break;
        }
        case 'clear': u.log=[]; break;
        case 'record': {
          need(dish);
          check(['pick','ate','draw'].includes(b.kind));
          const t=now();
          const last=u.log[0];
          if(last?.id===b.id && last.kind===b.kind && t-last.at<30000) break;
          if(b.label!==undefined)check(namesOf(dish).includes(b.label));
          u.log.unshift({id:b.id,kind:b.kind,at:t,...(b.label?{label:b.label}:{})}); cutoff(u.log,100);
          const date=Math.floor((t+7*3600000)/86400000);
          if(b.kind==='ate' && u.day!==date) {
            u.day=date; u.coins+=10; u.xp+=10;
          }
          break;
        }
        case 'hat': {
          check(Number.isInteger(b.item) && hats[b.item]);
          if(!u.inventory.includes(b.item)) {
            const cost=hats[b.item][2];
            check(u.coins>=cost,409,'Chưa đủ xu.');
            u.coins-=cost;
            u.inventory.push(b.item);
            d.ledger.unshift({name:u.name,item:b.item,cost,at:now()}); cutoff(d.ledger,500);
          }
          u.hat=b.item;
          break;
        }
        case 'club': {
          quota(d.clubs,500); quota(d.clubs.filter(c=>c.members.includes(id)),20);
          d.clubs.push({id:secret(),invite:secret(),title:clean(b.title,36),members:[id]}); break;
        }
        case 'joinClub': {
          const c=d.clubs.find(c=>c.invite===b.invite);
          need(c);
          check(!c.members.includes(id),409,'Bạn đã ở trong hội.');
          quota(c.members,50); quota(d.clubs.filter(v=>v.members.includes(id)),20);
          c.members.push(id); break;
        }
        case 'exit': {
          need(club);
          club.members=club.members.filter(x=>x!==id);
          club.invite=secret();
          d.clubs=d.clubs.filter(c=>c.members.length);
          break;
        }
        case 'rotate': case 'plan': case 'cancel': {
          authorized(club?.members[0]===id);
          if(b.op==='rotate') club.invite=secret();
          if(b.op==='cancel') delete club.plan;
          if(b.op==='plan') {
            check(Number.isSafeInteger(b.at) && b.at>now() && b.at-now()<366*86400000 && ['vote','battle','couple'].includes(b.mode),400,'Chọn giờ trong 365 ngày tới.');
            club.plan={at:b.at,mode:b.mode};
          }
          break;
        }
        case 'suggest': case 'help': {
          quota(d.inbox,1000);
          quota(d.inbox.filter(v=>v.by===id && v.status==='Đang chờ'),10);
          const t={id:secret(),by:id,type:b.op,text:clean(b.text,b.op==='help'?240:48),status:'Đang chờ'};
          if(b.op==='suggest') {
            check(Number.isInteger(b.price) && b.price>0 && b.price<=1000000 && ['food','drink'].includes(b.kind));
            Object.assign(t,{kind:b.kind,price:b.price});
          }
          d.inbox.unshift(t); break;
        }
        default: check(false);
      }
    });
    return view(id);
  }
  function admin(b) {
    if(b.op!=='dashboard') {
      mutate(d=>{
        if (b.adminRevision !== undefined) check(b.adminRevision === d.adminRevision, 409);
        check(Number.isSafeInteger(d.adminRevision + 1), 409);
        d.adminRevision++;
        const entry=d.entries.find(x=>x.id===b.id);
        const u=d.users.find(x=>x.id===b.id);
        switch(b.op) {
          case 'entry': {
            quota(d.entries,300);
            check(typeof b.type==='string' && Object.hasOwn(labels,b.type));
            check(Number.isSafeInteger(b.expires) && b.expires>now(),400,'Chọn ngày hết hạn trong tương lai.');
            if(b.url) {
              check(typeof b.url==='string' && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(b.url) && b.url.length<=600,400,'Chỉ nhận liên kết HTTPS công khai.');
              check(URL.canParse(b.url));
            }
            if(b.dish) need(menu.some(v=>v.id===b.dish));
            const mapping={};
            if(b.placeId || b.menuName || b.address || b.checked) {
              const dish=menu.find(v=>v.id===b.dish && !d.hidden.includes(v.id));
              check(b.type==='store' && dish && b.area && lookup(clean(b.area,60)),400,'Chọn đúng nhóm món và tỉnh, thành của quán.');
              check(typeof b.placeId==='string' && /^[A-Za-z0-9_-]{12,255}$/.test(b.placeId),400,'Nhập Google Place ID của đúng chi nhánh.');
              check(namesOf(dish).includes(b.menuName),400,'Chọn đúng tên món trong thực đơn quán.');
              check(b.checked===true && b.url && clean(b.address,160).length>=6,400,'Cần địa chỉ, nguồn thực đơn và xác nhận đã đối chiếu.');
              Object.assign(mapping,{checked:now(),address:clean(b.address,160),placeId:b.placeId,menuName:b.menuName});
            }
            d.entries.unshift({...mapping,id:secret(),type:b.type,title:clean(b.title,80),detail:clean(b.detail,200),url:b.url||'',
              dish:b.dish||'',area:b.area?clean(b.area,60):'',expires:b.expires});
            break;
          }
          case 'remove': need(entry); d.entries=d.entries.filter(e=>e!==entry); break;
          case 'site': d.title=clean(b.title,90); check(typeof b.tips==='boolean'); d.tips=b.tips; break;
          case 'vip':
            need(u);
            check([0,7,30,90].includes(b.days));
            u.vipUntil = b.days ? Math.max(now(), u.vipUntil || 0) + b.days * 86400000 : 0;
            break;
          case 'block': need(u); u.blocked=!u.blocked; break;
          case 'hide': {
            need(menu.some(v=>v.id===b.id));
            if(d.hidden.includes(b.id)) d.hidden=d.hidden.filter(x=>x!==b.id);
            else { check(menu.length-d.hidden.length>1,400,'Phải giữ ít nhất một món.'); d.hidden.push(b.id); }
            break;
          }
          case 'review': {
            const t=d.inbox.find(v=>v.id===b.id && v.status==='Đang chờ'); need(t);
            if(!b.approve) {t.status='Từ chối'; break;}
            if(t.type==='help') {t.status=clean(b.answer,180); break;}
            check(!menu.some(m=>namesOf(m).some(n=>n.toLocaleLowerCase('vi')===t.text.toLocaleLowerCase('vi'))),409,'Món đã có trong kho.');
            quota(d.extras,3600-base.length);
            const m={id:'m-'+secret().toLowerCase(),name:t.text,kind:t.kind,icon:t.kind==='drink'?'🥤':'🍽️',weapon:clean(b.weapon,32),price:t.price};
            validateMenu([m]); d.extras.push(m); t.status='Đã đăng'; break;
          }
          default: check(false);
        }
        d.audit.unshift({at:now(),op:b.op,revision:d.adminRevision,days:b.op==='vip'?b.days:undefined,subject:['vip','block'].includes(b.op)?u.name:undefined}); cutoff(d.audit,200);
      });
      if(b.op==='block') for(const [k,s] of sessions) if(s.id===b.id) sessions.delete(k);
      if(b.op==='review') menu.splice(0,menu.length,...base,...data.extras);
    }
    return {adminRevision:data.adminRevision,entries:data.entries,inbox:data.inbox.map(({by,...t})=>t),audit:data.audit,title:data.title,tips:data.tips,ledger:data.ledger,
      menu,hidden:data.hidden,users:data.users.map(u=>({...publicUser(u),id:u.id,vipUntil:u.vipUntil,blocked:!!u.blocked})),
      clubs:data.clubs.map(c=>({title:c.title,size:c.members.length,plan:c.plan}))};
  }
  function award(room) {
    if(!room.result?.dishes.length || !room.members.some(m=>m.account)) return;
    mutate(d=>{
      for(const m of room.members) {
        const u=d.users.find(v=>v.id===m.account && !v.blocked);
        if(!u) continue;
        u.log.unshift({ids:[...room.result.dishes],kind:'win',at:now(),mode:room.mode}); cutoff(u.log,100);
        if(room.winner===m) u.wins++;
        u.xp+=room.winner===m?20:5;
        u.coins+=room.winner===m?5:1;
      }
    });
  }
  return {menu,available,actor,account,view,admin,award,mutate,get data(){return data;}};
}
