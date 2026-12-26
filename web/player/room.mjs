import { modes, beats } from '../../shared/rules.mjs';
import { request } from '../common/api.mjs';
import { $, button, el, explain, message, price } from '../common/ui.mjs';

const endpoint = '/api/rooms';
const saved = 'angiday-room';
const confirmLeave = 'Rời phòng trong lúc chơi sẽ kết thúc trận của cả nhóm. Bạn muốn rời phòng?';

import {portrait,play,invite} from './media.mjs';
import {displayDish,meals,tastes,namesOf} from '../../shared/catalog.mjs';
import {norm} from '../../shared/explore.mjs';
import {row,muted,small} from './views.mjs';

export function roomClient(menu, home, hooks={}) {
  const root = $('#room');
  const byId = id => {
    const d=menu.find(d=>d.id===id);
    return d?displayDish(d,state?.filter.area):{name:'Món mới · tải lại trang',id,icon:'🍽️',weapon:'',price:0};
  };
  const description = id => {
    const d = byId(id);
    return d.icon + ' ' + d.name + ' · ' + price(d.price);
  };
  const picks = new Set();
  let invitePanel;
  let state, signature, timer, pending = false, generation = 0;
  function show(next) {
    const stamp = JSON.stringify({ ...next, remaining: undefined });
    if(state?.phase!==next.phase && next.phase!=='lobby' && document.body) {
      if($('#popup')?.open)$('#popup').close();
      window.scrollTo(0,0);
    }
    if(next.phase==='done' && state?.phase!=='done') {
      play(next.result.dishes.length?'win':'fail');
      hooks.done?.(next);
    } else if(state && next.round!==state.round) play('hit');
    else if(state?.phase==='lobby' && next.phase==='battle')play('ready');
    state = next;
    if (signature !== stamp) {
      signature = stamp;
      paint();
    }
    const clock = $('#clock');
    if (clock) {
      const label=Math.ceil(next.remaining/1000)+' giây';
      if(next.phase==='battle' && clock.textContent!==label && next.remaining<=2100)play('tick');
      clock.textContent=label;
    }
  }
  function active(next) {
    generation++;
    invitePanel=undefined;
    picks.clear();
    signature = null;
    message();
    $('#home').hidden = $('#join').hidden = true;
    if(document.body) {document.body.classList.add('playing');window.scrollTo(0,0);}
    play('enter');
    root.hidden = false;
    show(next);
    try { sessionStorage.setItem(saved, next.code); } catch { /* Chơi không lưu. */ }
    clearInterval(timer);
    timer = setInterval(() => {
      if (state && state.phase !== 'done') send({ op: 'state' });
    }, 600);
  }
  function reset() {
    generation++;
    clearInterval(timer);
    state = null;
    if(document.body) document.body.classList.remove('playing');
    root.hidden = true;
    root.replaceChildren();
    $('#home').hidden = $('#join').hidden = false;
    try { sessionStorage.removeItem(saved); } catch { /* Không có bộ nhớ. */ }
    home();
  }
  async function send(body) {
    if (!state) return;
    const poll = body.op === 'state';
    if (pending && poll) return;
    if (pending && !poll && pending !== 'state') return;
    const turn = ++generation;
    pending = body.op;
    if (!poll) message();
    try {
      if(!poll)play(({move:{'Đánh':'attack','Đỡ':'block','Phá':'break'}[body.choice],vote:'vote',likes:'heart',ready:'ready',start:'ready',dish:'tap'})[body.op]||'tap');
      const value = await request(endpoint + '/' + state.code, body);
      if (turn !== generation) return;
      if (value.left) return reset();
      if (body.op === 'avoid') {
        const draft = root.querySelector('details[open]');
        if (draft) draft.open = false;
      }
      show(value);
      if (poll && $('#message').dataset.reconnect === '1') message();
      $('#message').dataset.reconnect = '0';
    } catch (error) {
      if (turn !== generation) return;
      if (!poll) play('warning');
      if (error.status === 404 || (poll && error.status===403)) reset();
      $('#message').dataset.reconnect = error.status ? '0' : '1';
      explain(error);
    } finally {
      if (turn === generation || !state) pending = false;
    }
  }
  function paint() {
    const s = state;
    // Nếu roster thay đổi trong lúc người dùng chọn món, giữ nguyên danh sách đang sửa.
    const draft = root.querySelector('details[open]');
    const oldSearch=document.body?root.querySelector('input[data-fighter]'):null;
    const leave = button('Rời phòng', () => {
      if (['lobby', 'done'].includes(s.phase) || window.confirm(confirmLeave)) send({ op: 'leave' });
    }, 'quiet');
    const heading = el('div', 'intro', el('h1', '', modes[s.mode]), leave);
    const roster = el('div', 'roster', el('h3', '', 'Mã phòng'), el('strong', 'code', s.code),
      button('Sao chép mã', async event => {
        const target = event.currentTarget;
        try { await navigator.clipboard.writeText(s.code); target.textContent = 'Đã sao chép'; }
        catch { message('Chọn và sao chép mã phòng phía trên.'); }
      }, 'quiet'));
    if(s.phase==='lobby' && hooks.share) roster.append(invitePanel??=invite(s));
    s.members.forEach((m, i) => {
      const label = m.name + (m.name === s.me.name ? ' (bạn)' : '') + (!i ? ' · Chủ phòng' : (s.phase === 'lobby' && m.ready ? ' · Sẵn sàng' : ''));
      const detail = m.dish ? byId(m.dish).name + ' · ' + m.score + ' điểm' : '';
      const person=el('div','person');
      if(m.dish)person.append(portrait(byId(m.dish),true));
      person.append(el('div','',el('b','',label),el('small','',detail)));
      if(i>0 && s.me.host && s.phase==='lobby')person.append(button('Mời ra',()=>{
        if(window.confirm('Mời '+m.name+' ra khỏi phòng?'))send({op:'remove',name:m.name});
      },'text-btn'));
      roster.append(person);
    });
    const stage = el('div', 'stage compact');
    if(s.phase==='done' && s.result.dishes.length)stage.classList?.add('celebrate');
    if (s.phase === 'lobby') {
      stage.append(el('h2', '', 'Phòng chờ'), el('p', '', s.options.length + ' món phù hợp · ' +
        (s.filter.budget ? 'Tối đa ' + price(s.filter.budget) : 'Mọi mức giá')));
      stage.append(small([meals[s.filter.meal??'any'],s.filter.taste!=='any'?tastes[s.filter.taste]||'':'',s.filter.min?'Từ '+price(s.filter.min):'',s.filter.area].filter(Boolean).join(' · ')));
      if(s.mode!=='battle'){
        stage.append(el('div','shortlist',...s.options.map(id=>el('span','tag',byId(id).name))));
        if(s.me.host&&s.canShuffle)stage.append(muted('Đổi danh sách',()=>confirmList({op:'shuffle'})));
      }
      const avoid = el('details', '', el('summary', '', 'Loại món khỏi phòng (' + s.me.avoid.length + ')'));
      const choices = el('div', 'pick-list');
      for (const id of s.base) {
        const input = el('input');
        input.type = 'checkbox';
        input.value = id;
        input.checked = s.me.avoid.includes(id);
        choices.append(el('label', 'check', input, description(id)));
      }
      const filterOut=el('input');
      filterOut.placeholder='Tìm tên món cần loại';filterOut.type='search';
      filterOut.oninput=()=>{for(const label of choices.children)label.hidden=!norm(label.textContent).includes(norm(filterOut.value));};
      avoid.append(filterOut,choices, button('Áp dụng', () => {
        const ids = [...choices.querySelectorAll('input:checked')].map(c => c.value);
        send({ op: 'avoid', ids });
      }, 'quiet'));
      const details = draft ?? avoid;
      if (!s.me.ready) stage.append(details);
      function confirmList(body) {
        if (details.open) return message('Hãy áp dụng hoặc đóng danh sách loại trừ trước.');
        send({ ...body, version: s.version });
      }
      if (s.mode === 'battle' && s.options.length!==1) {
        stage.append(el('p', '', s.rules.rounds + ' hiệp · ' + s.rules.seconds + ' giây mỗi hiệp'));
        const select = el('select');
        select.setAttribute('aria-label', 'Chiến binh');
        select.add(new Option('Chọn chiến binh của bạn', ''));
        const find=el('input');
        find.placeholder='Tìm chiến binh theo món…';find.type='search';find.dataset.fighter='1';
        if(oldSearch && document.activeElement===oldSearch) find.value=oldSearch.value;
        const occupied=new Set(s.members.filter(m=>m.name!==s.me.name).map(m=>m.dish));
        const fill=()=>{
          select.length=1;
          for (const id of s.options){
            const d=byId(id);
            if(occupied.has(id)||!namesOf(d).some(n=>norm(n).includes(norm(find.value||''))))continue;
            select.add(new Option(description(id), id));
          }
          select.value=s.me.dish??'';
        };
        find.oninput=fill;fill();find.disabled=s.me.ready;
        stage.append(find);
        select.value = s.me.dish ?? '';
        select.disabled = s.me.ready;
        select.onchange = () => {
          if (select.value) send({ op: 'dish', id: select.value });
          else select.value = s.me.dish ?? '';
        };
        stage.append(select);
        if(s.me.dish)stage.append(el('div','picked',portrait(byId(s.me.dish),true),el('b','',byId(s.me.dish).weapon)));
      }
      if(s.options.length===1 && s.mode==='battle')stage.append(el('b','',description(s.options[0])));
      if(s.mode==='battle'&&s.options.length>1&&s.options.length<s.members.length)stage.append(small('Thiếu chiến binh cho cả nhóm. Hãy giảm loại trừ hoặc tạo lại phòng.'));
      if(s.dare) {
        const yes=el('input');yes.type='checkbox';yes.checked=s.consent;
        yes.onchange=()=>send({op:'consent',ok:yes.checked});
        stage.append(el('label','check',yes,'Tôi đồng ý thử thách vui nếu xếp cuối (chỉ khi cả nhóm đồng ý).'),small('Thử thách · Đặt biệt danh cho món thắng.'));
      }
      if (s.me.host) {
        const start = button(s.mode!=='couple'&&s.options.length===1?'Chốt món duy nhất':'Bắt đầu', () => confirmList({ op: 'start' }));
        start.disabled = s.members.length < 2 || !s.options.length || !s.members.slice(1).every(m => m.ready) ||
          (s.mode === 'battle' && s.options.length!==1 && !s.members.every(m => m.dish));
        stage.append(start);
        if(s.mode==='battle' && !s.scheduled && s.members.length===1 && s.options.length>1){
          const practice=muted('Đấu tập với Cáo',()=>confirmList({op:'practice'}));
          practice.disabled=!s.me.dish;
          stage.append(practice,small('Chọn chiến binh để tập. Trận tập không tính XP, xu và xếp hạng.'));
        }
        if (start.disabled) stage.append(el('small', '', !s.options.length ? 'Hãy kiểm tra món loại trừ.' :
          s.members.length < 2 ? 'Mời thêm người bằng mã phòng.' : 'Chờ chọn món và xác nhận sẵn sàng.'));
      } else {
        const ready = button(s.me.ready ? 'Hủy sẵn sàng' : 'Tôi đã sẵn sàng',
          () => confirmList({ op: 'ready', ready: !s.me.ready }));
        ready.disabled = !s.options.length || (s.mode === 'battle' && s.options.length!==1 && !s.me.dish);
        stage.append(ready);
        if (s.me.ready) stage.append(el('small', '', 'Đang chờ chủ phòng bắt đầu.'));
      }
    } else if (s.phase === 'done') {
      stage.append(el('h2', '', 'Kết quả'), el('p', '', s.result.note));
      if(s.dare && s.agreed && s.result.dishes.length && s.last.length) {
        const low=Math.min(...s.members.map(m=>m.score));
        stage.append(el('b','','Thử thách đặt tên món dành cho '+s.members.filter(m=>m.score===low).map(m=>m.name).join(', ')));
      }
      const chosen=el('div','stack');
      if(s.result.dishes.length===1)stage.append(portrait(byId(s.result.dishes[0]),true));
      if(s.result.dishes.length>1)stage.append(el('small','','Các món ngang nhau. Bạn có thể chốt riêng một món.'));
      const controls=el('div','actions');
      stage.append(controls);
      for (const id of s.result.dishes) {
        controls.append(button('Chốt ' + description(id), async () => {
          for(const btn of controls.children)btn.disabled=true;
          if(hooks.record && !await hooks.record(byId(id),'pick')){for(const btn of controls.children)btn.disabled=false;return;}
          chosen.replaceChildren(el('h2', '', 'Bạn đã chốt'), el('p', '', description(id)));
          if(hooks.tools)chosen.append(hooks.tools(byId(id),s.filter.area||''));
          play('confirm');
        }, 'quiet'));
      }
      stage.append(chosen,muted('Về trang chủ',()=>send({op:'leave'})));
    } else if (s.phase === 'battle') {
      const arena=el('div','arena');
      s.members.filter(m=>m.active).forEach(m=>arena.append(el('div','duelist',portrait(byId(m.dish),true),el('strong','',m.name+' · '+m.score))));
      if(s.practice)stage.append(el('small','','Đấu tập · Cáo chọn chiêu ngẫu nhiên từ đầu hiệp'));
      stage.append(arena);
      const clock = el('strong', 'clock');
      clock.id = 'clock';
      stage.append(el('h2', '', s.round <= s.rules.rounds ? 'Hiệp ' + s.round : 'Hiệp phụ ' + (s.round - s.rules.rounds)), clock);
      if(s.round===s.rules.rounds)stage.append(el('strong','tag','Điểm hiệp cuối ×2'));
      if (!s.me.active) stage.append(el('p', '', 'Đang xem hiệp phụ.'));
      else if (s.me.locked) stage.append(el('p', '', 'Đã khóa chiêu. Chờ hết giờ.'));
      else {
        const controls = el('div', 'actions moves');
        const weapon=byId(s.me.dish).weapon;
        stage.append(el('b','',weapon));
        for (const choice of Object.keys(beats)) {
          const b=button(choice, () => send({ op: 'move', round: s.round, choice }));
          b.title=choice+' thắng '+beats[choice];
          controls.append(b);
        }
        stage.append(controls, el('small', '', 'Đánh thắng Phá · Phá thắng Đỡ · Đỡ thắng Đánh'));
      }
    } else if (s.me.locked) {
      stage.append(el('h2', '', 'Đã gửi lựa chọn'), el('p', '', 'Đợi mọi người chọn xong nhé.'));
    } else {
      const voting = s.phase === 'vote';
      stage.append(el('h2', '', voting ? (s.round === 1 ? 'Bỏ phiếu' : 'Bỏ phiếu lại') : 'Món bạn thích'));
      if(!voting) {
        let pos=0;
        const card=el('div','swipe');
        const display=()=>{
          if(pos===s.options.length) {
            card.replaceChildren(el('h3','',picks.size+' món đã thích'),muted('Chọn lại',()=>{picks.clear();pos=0;display();}),
              button('Gửi lựa chọn',()=>send({op:'likes',ids:[...picks]})));
            return;
          }
          const id=s.options[pos];
          const choose=like=>{if(like)picks.add(id);play(like?'heart':'tap');pos++;display();};
          const pic=portrait(byId(id));
          let x;
          pic.onpointerdown=e=>{x=e.clientX;pic.setPointerCapture(e.pointerId);};
          pic.onpointerup=e=>{if(x!=null && Math.abs(e.clientX-x)>35)choose(e.clientX>x);x=null;};
          pic.onpointercancel=()=>{x=null;};
          card.replaceChildren(small((pos+1)+' / '+s.options.length+' · Vuốt phải để thích'),pic,el('h3','',description(id)),
            row(muted('← Bỏ qua',()=>choose(false)),button('Thích ♥',()=>choose(true))),
            muted('Gửi ngay '+picks.size+' món đã thích',()=>send({op:'likes',ids:[...picks]})));
        };
        display();stage.append(card);
      } else {
      const list = el('div', 'pick-list');
      for (const id of s.options) {
        const choice=muted(description(id),()=>send({op:'vote',round:s.round,choice:id}));
        choice.append(portrait(byId(id)));
        list.append(choice);
      }
      stage.append(list);
      }
    }
    if (s.last.length) stage.append(el('small', '', 'Hiệp vừa xong · ' + s.last.map(m => m.name + ' ' + m.move).join(' · ')));
    if (s.phase !== 'lobby' && draft) {
      message('Phòng đã bắt đầu. Các thay đổi chưa áp dụng sẽ không có hiệu lực.');
    }
    const restore=oldSearch&&document.activeElement===oldSearch;
    root.replaceChildren(heading, el('div', 'layout', roster, stage));
    if(restore)root.querySelector('input[data-fighter]')?.focus({preventScroll:true});
  }

  let entering = false;
  return {
    mode: () => state?.mode,
    leave:()=>send({op:'leave'}),
    async enter(code, body) {
      if (entering || state) return;
      entering = true;
      try { active(await request(endpoint + (code ? '/' + code : ''), body)); }
      finally { entering = false; }
    },
    async resume() {
      let code;
      try { code = sessionStorage.getItem(saved); } catch { return; }
      if (!/^[A-F0-9]{12}$/.test(code ?? '')) return;
      try { await this.enter(code, { op: 'state' }); }
      catch (error) { reset(); explain(error); }
    }
  };
}
