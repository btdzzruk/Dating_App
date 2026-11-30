import type { Message } from './api';

/** Số tin mỗi trang, phải khớp với limit trong ChatService.listMessages của backend. */
export const PAGE_SIZE = 30;

export interface History {
  /** Cũ → mới, liền mạch: giữa hai tin không thiếu tin nào. */
  messages: Message[];
  /** Có thể còn tin cũ hơn messages[0]. */
  hasMore: boolean;
}

export const EMPTY_HISTORY: History = { messages: [], hasMore: false };

/** Thêm tin vừa gửi / vừa nhận. */
export function addMessage(cur: History, message: Message): History {
  if (cur.messages.some((m) => m.id === message.id)) return cur;
  return { ...cur, messages: [...cur.messages, message] };
}

/**
 * Ghép trang mới nhất (lúc mở màn hình hoặc có mạng lại) vào những tin đang có.
 * Giữ các trang cũ đã tải nếu chúng nối liền với trang mới. Nếu lỡ quá nhiều tin nên bị đứt quãng
 * thì bỏ các trang cũ, cuộn lên sẽ tải lại, để không mất đoạn ở giữa.
 */
export function mergeLatest(cur: History, latest: Message[]): History {
  const ids = new Set(latest.map((m) => m.id));
  const joint = latest.length ? cur.messages.findIndex((m) => m.id === latest[0].id) : -1;
  const before = joint > 0 ? cur.messages.slice(0, joint) : [];
  // Tin đến qua socket hoặc vừa gửi trong lúc đang tải
  const last = latest.at(-1)?.created_at ?? '';
  const after = cur.messages.filter((m) => !ids.has(m.id) && m.created_at > last);
  return {
    messages: [...before, ...latest, ...after],
    hasMore: joint > 0 ? cur.hasMore : latest.length >= PAGE_SIZE,
  };
}

/** Ghép trang cũ hơn. Bỏ qua nếu tin cũ nhất đã đổi trong lúc tải (xem mergeLatest). */
export function prependOlder(cur: History, oldestId: string, page: Message[]): History {
  if (cur.messages[0]?.id !== oldestId) return cur;
  return { messages: [...page, ...cur.messages], hasMore: page.length >= PAGE_SIZE };
}
