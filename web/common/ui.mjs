export const $ = selector => document.querySelector(selector);
export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  // append đặt chuỗi dưới dạng văn bản, kể cả biệt danh và thông báo.
  node.append(...children);
  return node;
}
export function button(text, action, className = 'primary') {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
export function message(text = '') {
  const panel=$('#popup[open] #feedback');
  const target=panel?.id==='feedback'?panel:$('#message');
  target.textContent=text;
  clearTimeout(message.timer);
  if(text)message.timer=setTimeout(()=>{target.textContent='';},5500);
}
export function explain(error) {
  message(error.status ? error.message : 'Chưa kết nối được máy chủ. Hãy thử lại.');
}
export function price(amount) {
  return amount.toLocaleString('vi-VN') + ' đ';
}
export function result(dish, again, hooks={}) {
  const box = el('div', 'result',
    hooks.photo?.(dish)??el('span', 'food-symbol', dish.icon), el('h2', '', dish.name),
    el('p', '', 'Giá mẫu ' + price(dish.price) + ' · ' + dish.weapon));
  const pin = button('Chốt món', async () => {
    if(hooks.record && !(await hooks.record(dish,'pick')))return;
    pin.textContent = 'Đã chốt ' + dish.name;
    pin.disabled = true;
  });
  box.append(el('div', 'actions', pin, button('Chọn lại', again, 'quiet')));
  if(hooks.tools)box.append(hooks.tools(dish));
  return box;
}
