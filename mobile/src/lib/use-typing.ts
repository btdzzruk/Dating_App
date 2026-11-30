import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from './socket';

const SEND_EVERY_MS = 3000;
/** Dài hơn SEND_EVERY_MS để chữ "Đang nhập..." không nhấp nháy giữa hai lần báo. */
const EXPIRE_MS = 5000;

/**
 * "Đang nhập..." hai chiều. Chỉ có tín hiệu "đang nhập", không có tín hiệu "đã dừng": người kia ngừng gõ,
 * thoát app hay mất mạng thì chữ tự ẩn sau EXPIRE_MS.
 */
export function useTyping(matchId: string, myId?: string) {
  const [otherTyping, setOtherTyping] = useState(false);
  const lastSent = useRef(0);

  useEffect(() => {
    const s = getSocket();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      setOtherTyping(false);
    };
    const onTyping = (e: { matchId: string }) => {
      if (e.matchId !== matchId) return;
      clearTimeout(timer);
      setOtherTyping(true);
      timer = setTimeout(stop, EXPIRE_MS);
    };
    const onNew = ({ message }: { message: { match_id: string; sender_id: string } }) => {
      if (message.match_id === matchId && message.sender_id !== myId) stop();
    };
    s?.on('typing', onTyping);
    s?.on('message:new', onNew);
    return () => {
      stop();
      s?.off('typing', onTyping);
      s?.off('message:new', onNew);
    };
  }, [matchId, myId]);

  /** Gọi mỗi lần gõ phím, tự giãn cách. */
  const notifyTyping = useCallback(() => {
    const s = getSocket();
    const now = Date.now();
    if (!s?.connected || now - lastSent.current < SEND_EVERY_MS) return;
    lastSent.current = now;
    s.emit('typing', { matchId });
  }, [matchId]);

  /** Vừa gửi tin: lần gõ tiếp theo được báo ngay. */
  const resetTyping = useCallback(() => {
    lastSent.current = 0;
  }, []);

  return { otherTyping, notifyTyping, resetTyping };
}
