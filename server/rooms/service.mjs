import { randomBytes, randomInt } from 'node:crypto';
import { candidates, validFilter, pastMeals, regionalNames, sample } from '../../shared/catalog.mjs';
import { exact } from '../../shared/rules.mjs';
import { requireThat, sameKey, token } from '../security.mjs';
import { openBattle, move, tick } from './battle.mjs';
import { vote } from './vote.mjs';
import { match } from './couple.mjs';

export const lifetime = 2 * 60 * 60 * 1000;
const shape = (body, ...keys) => requireThat(exact(body, ['op', ...keys]));
const lobby = room => requireThat(room.phase === 'lobby', 409, 'Phòng đã bắt đầu.');

function member(name) {
  requireThat(typeof name === 'string' && name.length <= 48);
  const clean = name.normalize('NFC').trim().replace(/ +/g, ' ');
  requireThat(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,23}$/u.test(clean),
    400, 'Dùng biệt danh 1–24 ký tự, bắt đầu bằng chữ hoặc số.');
  return { key: token(), name: clean, dish: null, avoid: [], ready: false, active: true, score: 0 };
}

const groupCap={vote:8,couple:12,battle:Infinity};
function recentIds(db,account,provided=[]){
  requireThat(Array.isArray(provided)&&provided.length<=5&&provided.every(id=>typeof id==='string'&&id.length<=40));
  const user=account&&db?.data.users.find(u=>u.id===account);
  return user?pastMeals(user.log):provided;
}
function memberAvoid(list,base){
  requireThat(Array.isArray(list)&&list.length<=3600&&list.every(id=>typeof id==='string'&&id.length<=40));
  const avoid=new Set(list);
  return base.filter(id=>avoid.has(id));
}
function refresh(room) {
  const blocked = new Set(room.members.flatMap(m => [...m.avoid,...(m.required||[])]));
  const recent=new Set(room.members.flatMap(m=>m.recent??[]));
  const usable=room.order.filter(id=>!blocked.has(id));
  const next=usable.filter(id=>!recent.has(id)).concat(usable.filter(id=>recent.has(id))).slice(0,groupCap[room.mode]);
  // Bộ lọc chỉ loại món. Khi thay đổi tập ứng viên, mọi khách cần xem lại.
  if (next.length !== room.options.length || next.some((id, i) => id !== room.options[i])) {
    for (const m of room.members) m.ready = false;
    room.version++;
  }
  room.options = next;
  room.count=usable.length;
  for (const m of room.members) if (!room.options.includes(m.dish)) m.dish = null;
}

// Chỉ dựng các trường được phép hiển thị. Không chuyển cả room hoặc member sang JSON.
function view(room, me, now) {
  const battle = room.phase === 'battle';
  return {
    scheduled:!!room.club, practice:room.practice??false, dare:room.dare, consent:me.consent??false, agreed:room.members.every(m=>m.consent),
    expires:room.expires, code: room.code, mode: room.mode, phase: room.phase, round: room.round, version: room.version,
    options: [...room.options], base: room.phase === 'lobby' ? room.base.filter(id=>!me.required?.includes(id)) : [],
    canShuffle:room.phase==='lobby'&&room.options.length<room.count,
    rules: { ...room.rules }, filter: { ...room.filter },
    members: room.members.map(m => ({
      name: m.name, score: m.score, active: m.active, ready: m.ready,
      dish: room.mode === 'battle' ? m.dish : null
    })),
    me: {
      name: me.name, host: room.members[0] === me, active: me.active, ready: me.ready,
      dish: me.dish, avoid: [...me.avoid],
      locked: Boolean(me.move || me.vote || me.likes)
    },
    remaining: battle ? Math.max(0, room.deadline - now) : null,
    last: room.last ?? [], result: room.result ?? null
  };
}

export function rooms(menu, config, now = Date.now) {
  const store = new Map();
  function sweep() {
    const time = now();
    for (const [code,room] of store) {
      if(room.expires<=time) store.delete(code);
      else if(room.phase==='battle') {
        try { finish(room,room.members[0],time); } catch { /* Thử lại khi nhận yêu cầu tiếp theo. */ }
      }
    }
    for(const [tag,code] of clubRooms)if(!store.has(code))clubRooms.delete(tag);
  }
  function finish(room,me,time) {
    tick(room,time);
    if(room.phase==='done' && !room.recorded) {
      if(!room.practice) config.db?.award(room);
      room.recorded=true;
    }
    return view(room,me,time);
  }
  const clubRooms = new Map();
  function create(body,account) {
    const {avoid=[],dare=false,club,recent=[],...core}=body;
    body=core;
    requireThat(typeof dare==='boolean' && Array.isArray(avoid));
    shape(body, 'mode', 'name', 'filter');
    requireThat(body.op==='create' && ['vote','battle','couple'].includes(body.mode) && validFilter(body.filter));
    if(club!==undefined) {
      const c=config.db.data.clubs.find(c=>c.id===club && c.members.includes(account));
      requireThat(c?.plan && c.plan.mode===body.mode && now()>=c.plan.at && now()<c.plan.at+lifetime,409,'Lịch chưa mở hoặc đã hết giờ.');

      const tag=club+':'+c.plan.at;
      const old=clubRooms.get(tag);
      if(old && store.has(old) && store.get(old).expires>now()) {
        const room=store.get(old);
        const returning=room.members.find(m=>m.account===account && m.key);
        if(returning) {
          returning.key=token();
          return {key:returning.key,state:finish(room,returning,now())};
        }
        return act(old,undefined,{op:'join',name:body.name,avoid,recent,personal:body.filter},account);
      }
    }

    const list=candidates(config.db?.available()??menu,body.filter);
    const base=list.map(d=>d.id);
    const deck=list.map(d=>({id:d.id,near:regionalNames(d,body.filter.area).length>0}));
    const order=sample(deck,deck.length).map(d=>d.id);
    requireThat(base.length, 400, 'Chưa có món phù hợp. Hãy đổi bộ lọc.');
    sweep();
    requireThat(store.size < 100, 503, 'Đã đạt giới hạn phòng thử nghiệm.');
    const me = member(body.name);
    me.account=account;
    me.required=memberAvoid(config.db?.data.users.find(u=>account&&u.id===account)?.avoid||[],base);
    me.avoid=memberAvoid(avoid,base).filter(id=>!me.required.includes(id));
    me.recent=recentIds(config.db,account,recent);
    let code;
    do { code = randomBytes(6).toString('hex').toUpperCase(); } while (store.has(code));
    const room = {
      code, club, dare:dare && body.mode==="battle", mode: body.mode, phase: 'lobby', members: [me], round: 1, version: 1,
      rules: config.view().rules, filter: { ...body.filter }, base,order, options: order.slice(0,groupCap[body.mode]),
      expires: now() + lifetime
    };
    refresh(room);
    room.version=1;
    requireThat(room.options.length,400,'Không còn món sau khi loại trừ.');
    if(club) clubRooms.set(club+':'+config.db.data.clubs.find(c=>c.id===club).plan.at,code);
    store.set(code, room);
    return { key: me.key, state: view(room, me, now()) };
  }
  function act(code, key, body, account) {
    const time = now();
    const room = store.get(code);
    const denied = 'Không tìm thấy phòng hoặc phiên đã hết hạn.';
    if (room && room.expires <= time) store.delete(code);
    requireThat(room && room.expires > time, 404, denied);
    const me = room.members.find(m => sameKey(key, m.key));
    if(room.club)requireThat(config.db.data.clubs.some(c=>c.id===room.club && c.members.includes(account)),403,'Chỉ dành cho thành viên hội.');
    if(me?.account)requireThat(me.account===account,404,denied);
    if (body.op === 'join') {
      const {avoid=[],recent=[],personal,...fields}=body;
      requireThat(Array.isArray(avoid));
      shape(fields,'name');

      if (me) return { state: finish(room,me,time) };
      requireThat(!account || !room.members.some(m=>m.account===account),409,'Tài khoản đã có mặt trong phòng.');
      lobby(room);
      const limit = room.mode === 'couple' ? 2 : room.rules.maxPlayers;
      requireThat(room.members.length < limit, 409, 'Phòng đã đủ người.');
      const newcomer = member(body.name);
      requireThat(!room.members.some(m => m.name.toLowerCase() === newcomer.name.toLowerCase()),
        409, 'Biệt danh đã được dùng trong phòng.');
      newcomer.account=account;
      requireThat(personal===undefined||validFilter(personal),400,'Bộ lọc cá nhân chưa hợp lệ.');
      const personalPool=personal&&new Set(candidates(config.db?.available()??menu,personal).map(d=>d.id));
      const blocked=new Set(config.db?.data.users.find(u=>account&&u.id===account)?.avoid||[]);
      newcomer.required=room.base.filter(id=>blocked.has(id)||(personalPool&&!personalPool.has(id)));
      newcomer.avoid=memberAvoid(avoid,room.base).filter(id=>!newcomer.required.includes(id));
      newcomer.recent=recentIds(config.db,account,recent);
      if(personal){
        const blockedAll=new Set([...room.members,newcomer].flatMap(m=>[...m.avoid,...(m.required||[])]));
        requireThat(room.base.some(id=>!blockedAll.has(id)),409,'Không có món chung. Hãy kiểm tra lại bộ lọc cá nhân và phòng.');
      }
      room.members.push(newcomer);
      refresh(room);
      return { key: newcomer.key, state: view(room, newcomer, time) };
    }

    requireThat(me, 404, denied);
    tick(room, time);
    switch (body.op) {
      case 'state':
        shape(body);
        break;
      case 'consent':
        shape(body,'ok'); lobby(room);
        requireThat(room.dare && typeof body.ok==='boolean');
        me.consent=body.ok;
        break;
      case 'avoid':
        shape(body, 'ids');
        lobby(room);
        requireThat(Array.isArray(body.ids) && body.ids.length <= room.base.length &&
          body.ids.every(id => room.base.includes(id)&&!me.required?.includes(id)));
        me.ready = false;
        me.avoid = [...new Set(body.ids)];
        refresh(room);
        break;
      case 'shuffle': {
        shape(body,'version'); lobby(room);
        requireThat(me===room.members[0] && room.mode!=='battle',403);
        requireThat(body.version===room.version,409,'Danh sách vừa thay đổi.');
        const past=new Set(room.options);
        room.order=room.order.filter(id=>!past.has(id)).concat(room.options);
        refresh(room);
        break;
      }
      case 'dish':
        shape(body, 'id');
        lobby(room);
        requireThat(room.mode === 'battle' && room.options.includes(body.id), 400, 'Món không khả dụng.');
        requireThat(!room.members.some(m=>m!==me&&m.dish===body.id),409,'Chiến binh này đã được chọn. Hãy chọn món khác.');
        me.ready = false;
        me.dish = body.id;
        break;
      case 'ready':
        shape(body, 'version', 'ready');
        lobby(room);
        requireThat(room.members[0] !== me && typeof body.ready === 'boolean');
        requireThat(body.version === room.version, 409, 'Bộ lọc đã thay đổi. Hãy kiểm tra lại.');
        requireThat(!body.ready || (room.options.length && (room.mode !== 'battle' || room.options.length===1 || me.dish)),
          409, 'Hãy kiểm tra danh sách và chọn món trước.');
        me.ready = body.ready;
        break;
      case 'practice': {
        shape(body,'version');lobby(room);
        requireThat(room.mode==='battle' && !room.club && room.members.length===1 && room.version===body.version && me.dish && room.options.length>1,409,'Chọn chiến binh và giữ ít nhất 2 món để tập đấu.');
        const ai=member(me.name==='Cáo Bếp'?'Cáo Bếp 2':'Cáo Bếp');
        ai.bot=true;
        const options=room.options.filter(v=>v!==me.dish).slice(0,12);
        ai.dish=options[randomInt(options.length)];
        ai.ready=true;
        room.practice=true;
        room.dare=false;
        room.members.push(ai);
        openBattle(room,time);
        break;
      }
      case 'remove': {
        shape(body,'name');lobby(room);
        requireThat(me===room.members[0],403);
        const index=room.members.findIndex(m=>m.name===body.name);
        requireThat(index>0);
        room.members.splice(index,1);
        refresh(room);
        break;
      }
      case 'start':
        shape(body, 'version');
        requireThat(room.members[0] === me, 403, 'Chỉ chủ phòng được bắt đầu.');
        lobby(room);
        requireThat(room.members.length >= 2, 409, 'Cần ít nhất hai người.');
        requireThat(room.options.length, 409, 'Cả nhóm chưa có món phù hợp.');
        requireThat(body.version === room.version && room.members.slice(1).every(m => m.ready),
          409, 'Chờ mọi người xác nhận danh sách món.');
        if(room.mode!=='couple' && room.options.length===1){
          room.phase='done';
          room.result={dishes:[room.options[0]],note:'Chỉ còn một món phù hợp với cả nhóm.'};
        } else if (room.mode === 'battle') openBattle(room, time);
        else room.phase = room.mode;
        break;
      case 'move':
        shape(body, 'round', 'choice');
        move(room, me, body.round, body.choice);
        break;
      case 'vote':
        shape(body, 'round', 'choice');
        vote(room, me, body.round, body.choice);
        break;
      case 'likes':
        shape(body, 'ids');
        match(room, me, body.ids);
        break;
      case 'leave':
        shape(body);
        if (room.phase === 'lobby') {
          room.members = room.members.filter(m => m !== me);
          if (room.members.length) room.members[0].ready = false;
          refresh(room);
          if (!room.members.length) store.delete(code);
        } else {
          me.key = null;
          if (room.phase !== 'done') {
            room.phase = 'done';
            room.result = { dishes: [], note: 'Một thành viên đã rời trận. Hãy tạo phòng mới.' };
          }
        }
        return { clear: true, state: { left: true } };
      default:
        requireThat(false, 400, 'Thao tác không hợp lệ.');
    }
    return { state: finish(room,me,time) };
  }
  return {create,act,sweep,summary:()=>Array.from(store.values(),r=>({mode:r.mode,count:r.members.length,phase:r.phase,expires:r.expires}))};
}
