import { checkRole, dashboard } from './access.mjs';
import { routeURL } from '../shared/maps.mjs';
import { checkPlace } from './places.mjs';
import { createServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import QRCode from '../vendor/qr/index.js';
import { readdirSync, readFileSync } from 'node:fs';
import { exact } from '../shared/rules.mjs';
import { lifetime, rooms } from './rooms/service.mjs';
import { Problem, adminAccess, guard, headers, limiter, readJson, requireThat } from './security.mjs';

const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript', ttf:'font/ttf',webp:'image/webp',mp3:'audio/mpeg' };
function assets(isAdmin) {
  const area = isAdmin ? 'admin' : 'player';
  const files = new Map();
  const paths = ['shared/explore.mjs','shared/maps.mjs','web/common/styles.css', 'web/common/api.mjs', 'web/common/ui.mjs',
    'shared/rules.mjs', 'web/' + area + '/index.html', 'web/' + area + '/app.mjs'];
  if (!isAdmin) paths.push('shared/catalog.mjs', 'web/player/solo.mjs', 'web/player/room.mjs');
  if(!isAdmin) paths.push('web/player/media.mjs','web/player/recipes.mjs','web/player/views.mjs','web/player/filters.mjs','web/player/menu.css');
  for(const name of readdirSync(new URL('../web/assets/',import.meta.url))) {
    if(/^[a-z0-9-]+\.(webp|mp3|ttf)$/.test(name) && (!isAdmin || name.endsWith('.ttf') || name==='fox.webp')) paths.push('web/assets/'+name);
  }
  for (const path of paths) {
    const url = path.endsWith('index.html') ? '/' : '/' + path.replace(/^web\//, '');
    files.set(url, { type: types[path.split('.').at(-1)], source: readFileSync(new URL('../' + path, import.meta.url)) });
  }
  return files;
}

async function adminAction(access, config, header, body, take, placesKey, role) {
  if (body.op === 'login') {
    take('login', 5);
    requireThat(exact(body, ['op', 'key']));
    return access.login(body.key);
  }
  access.authorize(header);
  checkRole(role,body.op);
  if (body.op === 'view' && exact(body, ['op'])) return config.view();
  if (body.op === 'save' && exact(body, ['op', 'rules', 'revision'])) return config.save(body.rules, body.revision);
  if (body.op === 'undo' && exact(body, ['op', 'revision'])) return config.undo(body.revision);
  if (body.op === 'logout' && exact(body, ['op'])) {
    access.logout();
    return { ok: true };
  }
  const checkVersion = () => {
    if (body.op !== 'dashboard') {
      requireThat(body.adminRevision === config.db.data.adminRevision, 409,
        'Dữ liệu quản trị đã thay đổi. Hãy tải lại trước khi lưu.');
    }
  };
  checkVersion();
  if(placesKey&&body.op==='entry'&&body.type==='store'&&body.placeId){
    take('place',15);
    await checkPlace(body,placesKey);
    access.authorize(header);
    checkVersion();
  }
  return dashboard(config,role,body);
}

export function makeServer(config, { adminKey, now = Date.now, base, tls, placesKey, role = 'owner' } = {}) {
  const admin = adminKey !== undefined;
  const access = admin ? adminAccess(adminKey, now) : null;
  const db=config.db;
  const games = admin ? null : rooms(db.menu, config, now);
  if(games) config.summary=games.summary;
  const files = assets(admin);
  const buckets=new Map();
  const hostLimit=limiter(now);
  function quota(ip){
    const at=now();
    for(const [k,v] of buckets)if(at-v.last>120000)buckets.delete(k);
    if(!buckets.has(ip)){
      requireThat(buckets.size<256,429,'Máy chủ đang bận.');
      buckets.set(ip,{take:limiter(now),last:at});
    }
    const b=buckets.get(ip);
    b.last=at;
    return b.take;
  }
  const timer = games && setInterval(games.sweep, 60000);
  timer?.unref();
  const server = (tls ? httpsServer : createServer)({ ...tls,
    maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10000,
    keepAliveTimeout: 3000, connectionsCheckingInterval: 1000
  }, async (req, res) => {
    headers(res);
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    try {
      guard(req,base);
      hostLimit('requests',12000);
      const take=quota(req.socket.remoteAddress);
      take('requests', 2400);
      const path = req.url;
      const sid=/(?:^|;\s*)agduser=([\w-]{43})(?:;|$)/.exec(req.headers.cookie??'')?.[1];
      const secure=base?.startsWith('https:')?'; Secure':'';
      const user=db.actor(sid);
      if (req.method === 'GET') {
        const storeRoute=!admin && /^\/go\/place\/([A-F0-9]{16})$/.exec(path);
        if(storeRoute){
          const e=db.data.entries.find(v=>v.id===storeRoute[1]);
          const location=e&&!db.data.hidden.includes(e.dish)&&routeURL(e,now());
          if(!location){
            res.writeHead(410,{'Content-Type':'text/plain; charset=utf-8'});
            return res.end('Thông tin quán đã hết hạn hoặc được gỡ. Vui lòng quay lại ANGIDAY và tìm lại món.');
          }
          res.writeHead(302,{Location:location});
          return res.end();
        }
        if (!admin && path === '/api/menu') return json(200, db.menu);
        if(!admin && path==='/api/me') return json(200,db.view(user));
        const file = files.get(path);
        requireThat(file, 404, 'Không tìm thấy tài nguyên.');
        res.writeHead(200, { 'Content-Type': file.type + (file.type.startsWith('text/')?'; charset=utf-8':'') });
        return res.end(file.source);
      }
      requireThat(req.method === 'POST', 405, 'Phương thức không được hỗ trợ.');
      const roomPath = /^\/api\/rooms\/([A-F0-9]{12})$/.exec(path);
      requireThat(admin ? path === '/api/admin' : ['/api/rooms','/api/me','/api/qr'].includes(path) || roomPath, 404, 'Không tìm thấy.');
      const body = await readJson(req,!!roomPath||path==='/api/rooms');
      if (admin) return json(200, await adminAction(access, config, req.headers.authorization, body, take, placesKey, role));
      if (!(roomPath && body.op === 'state')) take('writes', 240);
      if(path==='/api/me') {
        if (['register','login'].includes(body.op)) {
          take('auth', 12);
          hostLimit('auth', 120);
        }
        const cookie=value=>res.setHeader('Set-Cookie','agduser='+value+'; Path=/api/; Max-Age='+(value?86400:0)+'; HttpOnly; SameSite=Strict'+secure);
        return json(200,await db.account(body,sid,cookie));
      }
      if(path==='/api/qr') {
        take('qr', 60);
        requireThat(exact(body, ['code']) || (body.op === 'qr' && exact(body, ['op', 'code'])));
        requireThat(typeof body.code==='string' && /^[A-F0-9]{12}$/.test(body.code));
        const qr=new QRCode(-1,0);
        qr.addData((base||'http://'+req.headers.host)+'/#join/'+body.code);
        qr.make();
        return json(200,qr.modules);
      }
      if (!roomPath || body.op === 'join') take('enter', 40);
      const key = /(?:^|;\s*)agd=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      const out = roomPath ? games.act(roomPath[1], key, body,user) : games.create(body,user);
      if (out.key || out.clear) {
        const code = roomPath?.[1] ?? out.state.code;
        res.setHeader('Set-Cookie', 'agd=' + (out.key ?? '') + '; Path=/api/rooms/' + code +
          '; Max-Age=' + (out.clear ? 0 : lifetime / 1000) + '; HttpOnly; SameSite=Strict'+secure);
      }
      json(200, out.state);
    } catch (error) {
      if (res.destroyed || res.headersSent) return;
      if (!req.complete) res.setHeader('Connection', 'close');
      if (error instanceof Problem) json(error.status, { error: error.message });
      else json(500, { error: 'Không xử lý được yêu cầu.' });
    }
  });
  server.maxConnections = 80;
  server.maxRequestsPerSocket = 200;
  server.setTimeout(15000);
  server.on('close', () => clearInterval(timer));
  return server;
}
