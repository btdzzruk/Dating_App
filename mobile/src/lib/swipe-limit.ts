import { Alert } from 'react-native';
import { showToast } from '@/components/toast';
import { ApiError } from './api';
import { createRateLimiter } from './rate-limiter';

/** Chặn bấm / vuốt quá nhanh. Chỉnh độ nhạy ở đây. Giới hạn lượt thích mỗi ngày do server quản lý. */
const take = createRateLimiter({ minGap: 700, window: 10_000, max: 10, cooldown: 5_000 });

/**
 * Gọi trước mỗi lượt thích / bỏ qua. Trả về false và hiện ô nhắc nếu quá nhanh.
 * Dùng chung một bộ đếm cho Khám phá, Lượt thích và trang hồ sơ.
 */
export function allowSwipe(): boolean {
  const wait = take(performance.now());
  if (wait === 0) return true;
  showToast(
    'Bạn ấn quá nhanh!',
    wait > 1000 ? `Thử lại sau ${Math.ceil(wait / 1000)} giây nhé.` : 'Chậm lại một chút nhé.',
  );
  return false;
}

export function showOutOfLikes() {
  showToast('Bạn đã hết lượt thích hôm nay', 'Lượt mới sẽ có lúc 00:00. Bạn vẫn có thể bỏ qua.');
}

/** Báo lỗi khi gửi lượt vuốt thất bại. */
export function showSwipeError(e: unknown) {
  if (e instanceof ApiError && e.status === 429) showToast('Bạn ấn quá nhanh!', 'Chờ vài giây rồi thử lại nhé.');
  else if (e instanceof ApiError && e.status === 403) showOutOfLikes();
  else if (e instanceof ApiError) Alert.alert('Chưa gửi được', e.message);
  else Alert.alert('Chưa gửi được', 'Kiểm tra kết nối mạng rồi thử lại nhé.');
}
