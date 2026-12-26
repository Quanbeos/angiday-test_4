import { sample } from '../../shared/catalog.mjs';
import { button, el, result } from '../common/ui.mjs';

import {art,portrait,play} from './media.mjs';

export function solo(root, mode, list, previous, hooks={}) {
  if (!list.length) {
    root.replaceChildren(el('p', '', 'Chưa có món phù hợp. Hãy đổi bộ lọc.'));
    return;
  }
  const again = hooks.again ?? (() => solo(root, mode, list, previous,hooks));
  function show(dish) {
    previous[mode] = dish.id;
    previous.last=[dish.id,...(previous.last||[]).filter(id=>id!==dish.id)].slice(0,5);
    const reveal=()=>{
      if(hooks.record) hooks.record(dish,'draw');
      root.replaceChildren(result(dish, again,hooks));
      play('gift');
    };
    play(mode==='box'?'open':'claw');
    const target=document.body && root.querySelector?.('img.reveal, .tile[aria-pressed=true]');
    if(!document.body || document.body.classList.contains('still') || matchMedia('(prefers-reduced-motion: reduce)').matches || !target?.animate) return reveal();
    for(const btn of root.querySelectorAll('button'))btn.disabled=true;
    target.animate(mode==='box'?[{transform:'scale(1)'},{transform:'rotate(12deg) scale(1.18)'},{transform:'rotate(-12deg)'},{transform:'scale(1.4)',opacity:0}]:
      [{transform:'translateY(0)'},{transform:'translateY(-36px)'},{transform:'translateY(-80px)',opacity:0}],{duration:580}).finished.then(()=>{if(target.isConnected)reveal();}).catch(reveal);
  }
  if (mode === 'box') {
    root.replaceChildren(art('mode0','','reveal'), el('h2', '', 'Hộp bí mật'),
      el('p', '', list.length + ' món đang chờ bạn khám phá.'),
      button('Mở hộp ngay', () => {
        const fresh=list.filter(d=>!(previous.last||[]).includes(d.id));
        const rest=list.filter(d=>d.id!==previous.box);
        show(sample(fresh.length?fresh:rest.length?rest:list,1,hooks.recent?.()||[])[0]);
      },'open-gift primary'));
    return;
  }

  const choices=sample(list,6,[...(hooks.recent?.()||[]),...(previous.tray||[]),...(previous.last||[])]);
  previous.tray=choices.map(d=>d.id);
  const grid = el('div', 'claw-grid');
  const grab = button('Gắp món', () => show(choices[index]));
  let index = 0;
  function select(n) {
    index = (n + choices.length) % choices.length;
    [...grid.children].forEach((node, i) => node.setAttribute('aria-pressed', String(i === index)));
    grab.textContent = 'Gắp ' + choices[index].name;
  }
  choices.forEach((dish, i) => {
    const cell = button('', () => {select(i);play('tap');}, 'tile');
    cell.append(portrait(dish,true),el('b','',dish.name));
    cell.title = dish.name;
    cell.setAttribute('aria-label', dish.name);
    grid.append(cell);
  });
  grid.onkeydown=e=>{
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[e.key];
    if(delta){e.preventDefault();select(index+delta);grid.children[index].focus();}
  };
  select(0);
  root.replaceChildren(el('h2', '', 'Gắp món'), el('p', '', 'Chạm để di chuyển cần gắp.'), grid,
    el('div', 'actions', button('←', () => select(index - 1), 'quiet'), grab,
      button('→', () => select(index + 1), 'quiet')), button('Đổi khay', again, 'text-btn'));
}
