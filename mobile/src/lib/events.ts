/** Kênh sự kiện nhỏ trong app — để các tab đồng bộ khi thao tác ở màn khác (vd. vuốt trong màn chi tiết hồ sơ). */
import type { Profile } from './api';

export interface SwipedEvent {
  userId: string;
  type: 'like' | 'pass' | 'super';
  matchId?: string;
  user?: Profile;
}

type Listener = (e: SwipedEvent) => void;
const listeners = new Set<Listener>();

export const swipeEvents = {
  emit(e: SwipedEvent) {
    listeners.forEach((l) => l(e));
  },
  on(l: Listener) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
