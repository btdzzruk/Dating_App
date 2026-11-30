/**
 * Chia sẻ app ra Internet bằng link tạm (Cloudflare Quick Tunnel). Cách dùng: xem README, mục "Chia sẻ từ xa".
 *
 *   điện thoại → Cloudflare → cổng này (chỉ nghe trên máy này) → backend cổng 3000
 *
 * Cổng phục vụ bản web đã build (mobile/dist) và chỉ chuyển tiếp các đường dẫn trong API bên dưới.
 * Không có /admin. Backend phải bật TEST_LOGINS, nếu không thì ai có link cũng vào được mọi tài khoản.
 *
 *   node share/start.mjs             # mở link công khai
 *   node share/start.mjs --local     # chỉ chạy cổng trên máy này để kiểm tra
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, relative, sep } from 'node:path';

const PORT = 8090;
const BACKEND = { host: '127.0.0.1', port: 3000 };
const DIST = join(import.meta.dirname, '..', 'mobile', 'dist');
const CLOUDFLARED = join(import.meta.dirname, 'bin', 'cloudflared.exe');
const MAX_BODY = 10 * 1024 * 1024;

// Danh sách cho phép, không phải danh sách cấm: /ADMIN, //admin, /%61dmin, /users/../admin đều không khớp
const API = /^\/(auth|users|discover|swipes|likes|matches|notifications|verification|uploads)(\/[A-Za-z0-9_-]+(\.[a-z]+)?)*$/;
const SOCKET = /^\/socket\.io\/$/;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
};

// Liệt kê file một lần lúc khởi động, nên đường dẫn lạ không bao giờ chạm tới ổ đĩa
const files = new Map();
function scan(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) scan(path);
    else if (TYPES[extname(name)]) files.set('/' + relative(DIST, path).split(sep).join('/'), path);
  }
}

function fail(res, status, message) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ statusCode: status, message }));
}

function sendFile(req, res, key) {
  const path = files.get(key);
  res.writeHead(200, {
    'Content-Type': TYPES[extname(path)],
    // Tên file trong _expo/static có mã băm nên lưu lâu được; index.html phải luôn mới
    'Cache-Control': key.startsWith('/_expo/static/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(path).on('error', () => res.destroy()).pipe(res);
}

/** Backend có đang tắt OTP chung không. */
async function loginIsPrivate() {
  try {
    const res = await fetch(`http://${BACKEND.host}:${BACKEND.port}/health`, { signal: AbortSignal.timeout(5000) });
    return (await res.json()).privateLogin === true;
  } catch {
    return false;
  }
}

const backendRequest = (req) =>
  http.request({
    ...BACKEND,
    method: req.method,
    path: req.url,
    headers: { ...req.headers, host: `${BACKEND.host}:${BACKEND.port}` },
  });

function proxy(req, res) {
  const out = backendRequest(req);
  out.on('response', (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.on('error', () => res.destroy()).pipe(res);
  });
  out.on('error', () => fail(res, 502, 'Máy chủ đang tắt, thử lại sau nhé'));
  res.on('close', () => out.destroy());

  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > MAX_BODY) {
      out.destroy();
      req.destroy();
    }
  });
  req.pipe(out);
}

const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const path = req.url.split('?')[0];
    if (req.method === 'GET' || req.method === 'HEAD') {
      let key = null;
      try {
        key = decodeURIComponent(path);
      } catch {
        return fail(res, 400, 'Đường dẫn không hợp lệ');
      }
      if (files.has(key)) return sendFile(req, res, key);
      // Mở hoặc tải lại một trang (vd. /likes trùng tên với API): trình duyệt xin HTML, còn app gọi API thì không
      if (!path.startsWith('/uploads/') && (req.headers.accept ?? '').includes('text/html')) {
        return sendFile(req, res, '/index.html');
      }
    }
    if (!API.test(path)) return fail(res, 404, 'Không tìm thấy');
    // Kiểm tra mỗi lần đăng nhập, phòng khi backend bị khởi động lại mà thiếu TEST_LOGINS
    if (path.startsWith('/auth/') && !(await loginIsPrivate())) {
      return fail(res, 503, 'Chưa thể đăng nhập từ xa, thử lại sau nhé');
    }
    proxy(req, res);
  } catch {
    fail(res, 500, 'Có lỗi xảy ra');
  }
});

// Nhắn tin realtime (WebSocket)
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  if (!SOCKET.test(req.url.split('?')[0])) return socket.destroy();
  const out = backendRequest(req);
  out.on('upgrade', (r, upstream, upstreamHead) => {
    const headers = [];
    for (let i = 0; i < r.rawHeaders.length; i += 2) headers.push(`${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}`);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers.join('\r\n')}\r\n\r\n`);
    if (upstreamHead.length) socket.write(upstreamHead);
    if (head.length) upstream.write(head);
    upstream.on('error', () => socket.destroy()).on('close', () => socket.destroy());
    socket.on('close', () => upstream.destroy());
    upstream.pipe(socket).pipe(upstream);
  });
  out.on('response', () => socket.destroy()); // backend từ chối nâng cấp
  out.on('error', () => socket.destroy());
  out.end();
});

function stop(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const local = process.argv.includes('--local');
if (!existsSync(join(DIST, 'index.html'))) stop('Chưa có bản web. Chạy: cd mobile && npx expo export --platform web');
scan(DIST);
if (!local && !existsSync(CLOUDFLARED)) stop('Thiếu share/bin/cloudflared.exe (xem README, mục "Chia sẻ từ xa")');
if (!(await loginIsPrivate())) stop('Backend chưa chạy, hoặc chưa đặt TEST_LOGINS trong backend/.env (đặt xong phải khởi động lại)');

server.on('error', (e) => stop(`Không mở được cổng ${PORT}: ${e.message}`));
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Cổng trung gian: http://127.0.0.1:${PORT}`);
  if (local) return;
  const tunnel = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let log = '';
  let shown = false;
  tunnel.stderr.on('data', (d) => {
    if (shown) return;
    log = (log + d).slice(-20_000);
    const url = /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/.exec(log)?.[0];
    if (!url) return;
    shown = true;
    console.log(`\n  Link chia sẻ: ${url}\n\nGiữ cửa sổ này mở. Bấm Ctrl+C để tắt link.`);
  });
  tunnel.on('error', (e) => stop(`Không chạy được cloudflared: ${e.message}`));
  tunnel.on('exit', () => stop(`Link đã tắt.${shown ? '' : `\n${log}`}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => (tunnel.kill(), process.exit(0)));
  process.on('exit', () => tunnel.kill());
});
