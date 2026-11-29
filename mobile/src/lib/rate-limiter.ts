export interface RateLimits {
  /** Khoảng cách tối thiểu giữa 2 lượt (ms). */
  minGap: number;
  /** Tối đa `max` lượt trong mỗi `window` ms... */
  window: number;
  max: number;
  /** ...vượt quá thì phải nghỉ chừng này (ms). */
  cooldown: number;
}

/**
 * Trả về hàm xin phép một lượt: 0 = được phép (đã tính lượt), > 0 = bị chặn, số ms còn phải chờ.
 * Lượt bị chặn không được tính, nên bấm tiếp không làm thời gian chờ dài thêm.
 */
export function createRateLimiter({ minGap, window, max, cooldown }: RateLimits) {
  let accepted: number[] = [];
  let blockedUntil = -Infinity;

  return (now: number): number => {
    if (now < blockedUntil) return blockedUntil - now;

    const last = accepted.at(-1);
    if (last !== undefined && now - last < minGap) return minGap - (now - last);

    accepted = accepted.filter((t) => now - t < window);
    if (accepted.length >= max) {
      accepted = [];
      blockedUntil = now + cooldown;
      return cooldown;
    }
    accepted.push(now);
    return 0;
  };
}
