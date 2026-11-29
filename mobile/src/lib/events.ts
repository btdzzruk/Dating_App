/** Kênh sự kiện nhỏ trong app — để các tab đồng bộ khi thao tác ở màn khác (vd. vuốt trong màn chi tiết hồ sơ). */
import type { Profile } from './api';

export interface SwipedEvent {
  userId: string;
  type: 'like' | 'pass' | 'super';
  matchId?: string;
  user?: Profile;
}

function createChannel<T>() {
  const listeners = new Set<(e: T) => void>();
  return {
    emit(e: T) {
      listeners.forEach((l) => l(e));
    },
    on(l: (e: T) => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

export const swipeEvents = createChannel<SwipedEvent>();

/** Sự kiện socket làm danh sách thông báo thay đổi ('connect': có thể đã lỡ sự kiện lúc mất kết nối). */
export const NOTIFICATION_EVENTS = ['connect', 'like:new', 'match:new', 'match:removed', 'verification:updated'] as const;

/** Bộ lọc hoặc vị trí vừa đổi → Khám phá cần tải lại. */
export const discoverRefresh = createChannel<void>();
