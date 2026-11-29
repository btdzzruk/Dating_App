/** "2 phút", "15 phút", "Hôm qua"... giống thiết kế màn Trò chuyện. */
export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'Vừa xong';
  if (diff < 3600) return `${Math.floor(diff / 60)} phút`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ`;
  if (diff < 172800) return 'Hôm qua';
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

/** "Đang hoạt động" / "Hoạt động 5 phút trước" / "... 3 giờ / 2 ngày / 4 tháng trước". */
export function presenceLabel(p: { online: boolean; last_active: string }, now: number) {
  if (p.online) return 'Đang hoạt động';
  const min = Math.floor((now - new Date(p.last_active).getTime()) / 60_000);
  if (min < 1) return 'Vừa mới hoạt động';
  if (min < 60) return `Hoạt động ${min} phút trước`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `Hoạt động ${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Hoạt động ${days} ngày trước`;
  return `Hoạt động ${Math.floor(days / 30)} tháng trước`;
}

export function distanceLabel(km: number | null | undefined) {
  if (km == null) return null;
  return km < 1 ? 'Cách bạn < 1 km' : `Cách bạn ${Math.round(km)} km`;
}
