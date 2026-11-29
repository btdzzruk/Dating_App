import { useEffect, useState } from 'react';
import { api, type Presence } from './api';
import { getSocket } from './socket';

const REFRESH_MS = 60_000;

/**
 * Trạng thái hoạt động của người kia trong một cuộc trò chuyện. Socket báo ngay khi thay đổi; mỗi phút
 * hỏi lại server một lần để số phút luôn đúng và không bị kẹt nếu lỡ một sự kiện.
 * `now` đi kèm kết quả để giao diện vẽ lại khi thời gian trôi qua.
 */
export function usePresence(matchId: string) {
  const [state, setState] = useState<{ presence: Presence | null; now: number }>({ presence: null, now: 0 });

  useEffect(() => {
    let active = true;
    let seq = 0;
    let otherId: string | null = null;

    const refresh = () => {
      const mine = ++seq; // có kết quả mới hơn thì bỏ kết quả về muộn
      api<Presence>(`/matches/${matchId}/presence`)
        .then((presence) => {
          if (!active) return;
          otherId = presence.userId;
          if (mine === seq) setState({ presence, now: Date.now() });
        })
        .catch(() => {
          // Không biết chắc thì ẩn đi, không để "Đang hoạt động" sai
          if (active && mine === seq) setState({ presence: null, now: Date.now() });
        });
    };
    const onPresence = (p: Presence) => {
      if (otherId === null) return refresh(); // chưa biết người kia là ai
      if (p.userId !== otherId) return;
      seq++;
      setState({ presence: p, now: Date.now() });
    };

    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    const s = getSocket();
    s?.on('presence', onPresence);
    s?.on('connect', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      s?.off('presence', onPresence);
      s?.off('connect', refresh);
    };
  }, [matchId]);

  return state;
}
