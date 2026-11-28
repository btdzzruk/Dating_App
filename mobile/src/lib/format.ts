/** "2 phút", "15 phút", "Hôm qua"... giống thiết kế màn Trò chuyện. */
export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'Vừa xong';
  if (diff < 3600) return `${Math.floor(diff / 60)} phút`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ`;
  if (diff < 172800) return 'Hôm qua';
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function distanceLabel(km: number | null | undefined) {
  if (km == null) return null;
  return km < 1 ? 'Cách bạn < 1 km' : `Cách bạn ${Math.round(km)} km`;
}
