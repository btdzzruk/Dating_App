/** Trang HTML cho admin: duyệt xác minh selfie, xử lý báo cáo, tài khoản đã khoá (một file, không cần build). Dữ liệu người dùng chỉ được gán qua textContent. */
export const ADMIN_PAGE = /* html */ `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>mơ. — Quản trị</title>
<style>
  :root { --bg:#FBF7F4; --card:#fff; --primary:#D4727A; --dark:#B85A63; --soft:#F8E6E5; --text:#2B2523; --muted:#8C8582; --border:#EFE7E3; --ok:#4CAF7A; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background:var(--bg); color:var(--text); }
  header { display:flex; flex-wrap:wrap; z-index:1; align-items:center; gap:16px; padding:16px 24px; background:var(--card); border-bottom:1px solid var(--border); position:sticky; top:0; }
  h1 { margin:0; font-size:22px; color:var(--primary); }
  nav { display:flex; flex-wrap:wrap; gap:8px; margin-left:auto; }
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
  .item.wide { grid-template-columns:1fr; }
  .reports { margin:10px 0; padding:0; list-style:none; display:grid; gap:6px; max-height:260px; overflow:auto; }
  .reports li { background:var(--bg); border-radius:10px; padding:8px 12px; font-size:14px; overflow-wrap:anywhere; }
  .bio { margin-bottom:10px; font-size:14px; white-space:pre-wrap; overflow-wrap:anywhere; }
  .lock { background:var(--dark); color:#fff; }
  .hint { color:var(--muted); font-size:13px; }
  @media (max-width: 640px) { .item { grid-template-columns:1fr; } .selfie, .noselfie { width:100%; } }
</style>
</head>
<body>
<header>
  <h1>mơ.</h1><span class="hint">Quản trị</span>
  <nav>
    <button data-view="reports">Báo cáo</button>
    <button data-view="locked">Đã khoá</button>
    <button data-view="pending" class="active">Xác minh: chờ duyệt</button>
    <button data-view="approved">Xác minh: đã duyệt</button>
    <button data-view="rejected">Xác minh: từ chối</button>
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
const LOCK_REASONS = [
  'Lừa đảo hoặc xin tiền',
  'Nội dung khiêu dâm',
  'Quấy rối, xúc phạm người khác',
  'Hồ sơ giả hoặc mạo danh',
  'Chưa đủ 18 tuổi',
  'Spam hoặc quảng cáo',
  'Vi phạm Điều khoản sử dụng',
];
const VIEWS = {
  reports: { path: '/admin/api/reports', empty: 'Không có báo cáo nào đang chờ.', render: renderReported },
  locked: { path: '/admin/api/locked-users', empty: 'Không có tài khoản nào bị khoá.', render: renderLocked },
  pending: { path: '/admin/api/verifications?status=pending', empty: 'Không có yêu cầu nào.', render },
  approved: { path: '/admin/api/verifications?status=approved', empty: 'Không có yêu cầu nào.', render },
  rejected: { path: '/admin/api/verifications?status=rejected', empty: 'Không có yêu cầu nào.', render },
};
let view = 'pending';
const list = document.getElementById('list');
const fmt = (d) => d ? new Date(d).toLocaleString('vi-VN') : '';
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Lỗi ' + res.status);
  return res.json();
}

async function load() {
  const current = view;
  const v = VIEWS[current];
  list.replaceChildren(el('div', { className: 'empty', textContent: 'Đang tải...' }));
  try {
    const rows = await api(v.path);
    if (view !== current) return; // đã chuyển sang tab khác trong lúc tải
    list.replaceChildren();
    if (!rows.length) list.append(el('div', { className: 'empty', textContent: v.empty }));
    for (const r of rows) list.append(v.render(r));
  } catch (e) {
    if (view !== current) return;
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

/** Thẻ thông tin một người, dùng cho tab Báo cáo và Đã khoá. */
function userCard(u) {
  const node = el('div', { className: 'item wide' });
  const body = el('div');
  const about = [u.phone, u.job, u.city, u.verified ? 'đã xác minh' : '', 'tham gia ' + fmt(u.created_at)];
  const photos = el('div', { className: 'photos' });
  for (const url of u.photos) photos.append(el('img', { src: url, alt: '' }));
  if (!u.photos.length) photos.append(el('span', { className: 'hint', textContent: 'Không có ảnh hồ sơ' }));
  body.append(
    el('p', { className: 'name', textContent: (u.name || 'Chưa đặt tên') + (u.age ? ', ' + u.age : '') }),
    el('div', { className: 'meta', textContent: about.filter(Boolean).join(' · ') }),
    photos,
  );
  if (u.bio) body.append(el('div', { className: 'bio', textContent: u.bio }));
  node.append(body);
  return { node, body };
}

/** Gửi thao tác, khoá các nút trong lúc chờ. Xong thì tải lại vì dữ liệu có thể đã đổi. */
async function submit(actions, path, body) {
  const controls = actions.querySelectorAll('button, select');
  controls.forEach((x) => { x.disabled = true; });
  try {
    await api(path, { method: 'POST', body: JSON.stringify(body || {}) });
    load();
  } catch (e) {
    alert(e.message);
    controls.forEach((x) => { x.disabled = false; });
  }
}

function renderReported(u) {
  const { node, body } = userCard(u);
  const history = [];
  if (u.dismissed) history.push(u.dismissed + ' báo cáo từng bị bỏ qua');
  if (u.actioned) history.push(u.actioned + ' báo cáo từng dẫn tới khoá');
  body.append(el('div', { className: 'pose', textContent: u.reporters + ' người báo cáo' }));
  if (history.length) body.append(el('div', { className: 'hint', textContent: 'Trước đây: ' + history.join(', ') }));
  const ul = el('ul', { className: 'reports' });
  for (const r of u.reports) {
    const li = el('li');
    li.append(
      el('div', { textContent: r.reason }),
      el('div', { className: 'hint', textContent: (r.from_name || 'Chưa đặt tên') + ' (' + r.from_phone + ') · ' + fmt(r.created_at) }),
    );
    ul.append(li);
  }
  body.append(ul);
  if (u.total > u.reports.length) {
    body.append(el('div', { className: 'hint', textContent: 'Đang hiện ' + u.reports.length + ' trên ' + u.total + ' báo cáo.' }));
  }

  const actions = el('div', { className: 'actions' });
  const sel = el('select');
  sel.append(el('option', { value: '', textContent: 'Chọn lý do khoá...' }));
  for (const reason of LOCK_REASONS) sel.append(el('option', { value: reason, textContent: reason }));
  const lock = el('button', { className: 'lock', textContent: 'Khoá tài khoản', disabled: true });
  const skip = el('button', { className: 'reject', textContent: 'Bỏ qua báo cáo' });
  sel.onchange = () => { lock.disabled = !sel.value; };
  lock.onclick = () => submit(actions, '/admin/api/users/' + u.id + '/lock', { reason: sel.value });
  skip.onclick = () => submit(actions, '/admin/api/reports/dismiss', { reportIds: u.reports.map((r) => r.id) });
  actions.append(sel, lock, skip);
  body.append(actions, el('div', { className: 'hint', textContent: 'Người bị khoá sẽ thấy lý do này, nhưng không biết ai báo cáo.' }));
  return node;
}

function renderLocked(u) {
  const { node, body } = userCard(u);
  const actions = el('div', { className: 'actions' });
  const unlock = el('button', { className: 'approve', textContent: 'Mở khoá' });
  unlock.onclick = () => submit(actions, '/admin/api/users/' + u.id + '/unlock');
  actions.append(unlock);
  body.append(
    el('div', { className: 'pose', textContent: 'Khoá lúc ' + fmt(u.locked_at) + ': ' + (u.lock_reason || 'không rõ lý do') }),
    actions,
  );
  return node;
}

for (const b of document.querySelectorAll('nav button')) {
  b.onclick = () => {
    view = b.dataset.view;
    document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('active', x === b));
    load();
  };
}
load();
</script>
</body>
</html>`;
