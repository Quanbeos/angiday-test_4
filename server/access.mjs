import { requireThat } from './security.mjs';

export function checkRole(role,op) {
  const read = ['dashboard','view','logout'];
  const write = ['save','undo','site','entry','remove','review','vip','block','hide'];
  requireThat(['owner','monitor'].includes(role) &&
    (read.includes(op) || (role === 'owner' && write.includes(op))),403,'Vai trò không có quyền này.');
}

export function dashboard(config,role,body) {
  checkRole(role,body.op);
  const rooms = config.summary?.() ?? [];
  if (role === 'monitor') {
    const data = config.db.data;
    return {
      role, rooms, counts: {
        users:data.users.length, menu:config.db.available().length, clubs:data.clubs.length,
        pending:data.inbox.filter(t=>t.status==='Đang chờ').length,
        entries:data.entries.filter(e=>e.expires>Date.now()).length
      }
    };
  }
  return {...config.db.admin(body),rooms,role};
}
