/** Trang HTML duyệt xác minh selfie (một file, không cần build). Dữ liệu người dùng chỉ được gán qua textContent. */
export const ADMIN_PAGE = /* html */ `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>mơ. — Duyệt xác minh</title>
<style>
  :root { --bg:#FBF7F4; --card:#fff; --primary:#D4727A; --dark:#B85A63; --soft:#F8E6E5; --text:#2B2523; --muted:#8C8582; --border:#EFE7E3; --ok:#4CAF7A; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background:var(--bg); color:var(--text); }
  header { display:flex; align-items:center; gap:16px; padding:16px 24px; background:var(--card); border-bottom:1px solid var(--border); position:sticky; top:0; }
  h1 { margin:0; font-size:22px; color:var(--primary); }
  nav { display:flex; gap:8px; margin-left:auto; }
  nav button { border:1px solid var(--border); background:var(--card); border-radius:999px; padding:6px 14px; cursor:pointer; font-size:14px; }
  nav button.active { background:var(--primary); border-color:var(--primary); color:#fff; }
  main { padding:24px; max-width:1100px; margin:0 auto; display:grid; gap:16px; }
  .empty { text-align:center; color:var(--muted); padding:48px; }
  .item { background:var(--card); border-radius:20px; padding:16px; display:grid; grid-template-columns: 240px 1fr; gap:16px; }
  .selfie { width:240px; aspect-ratio:3/4; object-fit:cover; border-radius:14px; background:var(--soft); }
  .noselfie { width:240px; aspect-ratio:3/4; border-radius:14px; background:var(--soft); display:flex; align-items:center; justify-content:center; color:var(--muted); font-size:13px; }
  .pose { background:var(--soft); color:var(--dark); border-radius:10px; padding:8px 12px; font-size:14px; display:inline-block; }
  .name { font-size:18px; font-weight:700; margin:0 0 4px; }
  .meta { color:var(--muted); font-size:13px; margin-bottom:10px; }
  .photos { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; }
  .photos img { width:96px; aspect-ratio:3/4; object-fit:cover; border-radius:10px; background:var(--soft); }
  .actions { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px; }
  .actions button { border:0; border-radius:12px; padding:10px 16px; font-weight:600; cursor:pointer; font-size:14px; }
  .approve { background:var(--ok); color:#fff; }
  .reject { background:var(--soft); color:var(--dark); }
  select { border:1px solid var(--border); border-radius:10px; padding:9px; font-size:14px; }
  .status { font-weight:600; }
  .hint { color:var(--muted); font-size:13px; }
  @media (max-width: 640px) { .item { grid-template-columns:1fr; } .selfie, .noselfie { width:100%; } }
</style>
</head>
<body>
<header>
  <h1>mơ.</h1><span class="hint">Duyệt xác minh selfie</span>
  <nav>
    <button data-status="pending" class="active">Chờ duyệt</button>
    <button data-status="approved">Đã duyệt</button>
    <button data-status="rejected">Từ chối</button>
  </nav>
</header>
<main id="list"></main>
<template id="tpl">
  <div class="item">
    <div class="left"></div>
    <div>
      <p class="name"></p>
      <div class="meta"></div>
      <div class="pose"></div>
      <div class="hint" style="margin-top:10px">Ảnh hồ sơ — so sánh khuôn mặt với selfie:</div>
      <div class="photos"></div>
      <div class="actions"></div>
    </div>
  </div>
</template>
<script>
const REASONS = [
  'Không đúng tư thế yêu cầu',
  'Khuôn mặt không khớp ảnh hồ sơ',
  'Ảnh mờ / thiếu sáng / không thấy rõ mặt',
  'Ảnh chụp lại màn hình hoặc ảnh có sẵn',
];
let status = 'pending';
const list = document.getElementById('list');
const fmt = (d) => d ? new Date(d).toLocaleString('vi-VN') : '';
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Lỗi ' + res.status);
  return res.json();
}

async function load() {
  list.replaceChildren(el('div', { className: 'empty', textContent: 'Đang tải...' }));
  try {
    const rows = await api('/admin/api/verifications?status=' + status);
    list.replaceChildren();
    if (!rows.length) list.append(el('div', { className: 'empty', textContent: 'Không có yêu cầu nào.' }));
    for (const r of rows) list.append(render(r));
  } catch (e) {
    list.replaceChildren(el('div', { className: 'empty', textContent: e.message }));
  }
}

function render(r) {
  const node = document.getElementById('tpl').content.firstElementChild.cloneNode(true);
  const left = node.querySelector('.left');
  if (r.has_selfie) left.append(el('img', { className: 'selfie', src: '/admin/api/verifications/' + r.id + '/selfie', alt: 'selfie' }));
  else left.append(el('div', { className: 'noselfie', textContent: 'Selfie đã được xoá sau khi duyệt' }));
  node.querySelector('.name').textContent = (r.name || 'Chưa đặt tên') + (r.age ? ', ' + r.age : '');
  node.querySelector('.meta').textContent = r.phone + ' · gửi lúc ' + fmt(r.created_at) + (r.reviewed_at ? ' · duyệt lúc ' + fmt(r.reviewed_at) : '');
  node.querySelector('.pose').textContent = 'Tư thế yêu cầu: ' + (r.pose ? r.pose.emoji + ' ' + r.pose.text : '?');
  const photos = node.querySelector('.photos');
  for (const url of r.photos) photos.append(el('img', { src: url, alt: '' }));
  if (!r.photos.length) photos.append(el('span', { className: 'hint', textContent: 'Không có ảnh hồ sơ' }));

  const actions = node.querySelector('.actions');
  if (r.status === 'pending') {
    const ok = el('button', { className: 'approve', textContent: '✓ Duyệt' });
    const sel = el('select');
    for (const reason of REASONS) sel.append(el('option', { value: reason, textContent: reason }));
    const no = el('button', { className: 'reject', textContent: '✕ Từ chối' });
    const act = async (path, body) => {
      ok.disabled = no.disabled = true;
      try { await api(path, { method: 'POST', body: JSON.stringify(body || {}) }); node.remove(); if (!list.children.length) load(); }
      catch (e) { alert(e.message); ok.disabled = no.disabled = false; }
    };
    ok.onclick = () => act('/admin/api/verifications/' + r.id + '/approve');
    no.onclick = () => act('/admin/api/verifications/' + r.id + '/reject', { reason: sel.value });
    actions.append(ok, sel, no);
  } else {
    actions.append(el('span', { className: 'status', textContent: r.status === 'approved' ? '✓ Đã duyệt' : '✕ Từ chối: ' + (r.reject_reason || '') }));
  }
  return node;
}

for (const b of document.querySelectorAll('nav button')) {
  b.onclick = () => {
    status = b.dataset.status;
    document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('active', x === b));
    load();
  };
}
load();
</script>
</body>
</html>`;
