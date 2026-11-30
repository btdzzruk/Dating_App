import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_WRONG = 5;
const BLOCK_MS = 15 * 60 * 1000;

const sha = (s: string) => createHash('sha256').update(s).digest();

/**
 * Đăng nhập khi chia sẻ app ra Internet mà chưa có SMS: chỉ các số trong TEST_LOGINS vào được, mỗi số một
 * mã bí mật riêng. Sai 5 lần thì khoá số đó 15 phút (xin mã lại không xoá được bộ đếm).
 * Cấu hình sai thì báo lỗi để server không khởi động, tránh lặng lẽ quay về OTP chung.
 */
export class TestLogins {
  private readonly codes = new Map<string, Buffer>();
  private readonly wrong = new Map<string, { count: number; blockedUntil: number }>();

  /** config dạng "số:mã,số:mã" */
  constructor(config: string) {
    for (const entry of config.split(',')) {
      const m = /^(0\d{9}):(\d{6})$/.exec(entry.trim());
      if (!m || m[2] === '123456' || /^(\d)\1+$/.test(m[2]) || this.codes.has(m[1])) {
        throw new Error('TEST_LOGINS sai: cần dạng "0xxxxxxxxx:mã 6 số", cách nhau bằng dấu phẩy, mã không dễ đoán');
      }
      this.codes.set(m[1], sha(m[2]));
    }
  }

  verify(phone: string, code: string, now = Date.now()): 'ok' | 'wrong' | 'blocked' {
    const expected = this.codes.get(phone);
    if (!expected) return 'wrong';
    let w = this.wrong.get(phone);
    if (w && w.blockedUntil > now) return 'blocked';
    if (!w || w.blockedUntil) w = { count: 0, blockedUntil: 0 }; // hết thời gian khoá → đếm lại

    if (timingSafeEqual(sha(code), expected)) {
      this.wrong.delete(phone);
      return 'ok';
    }
    w.count++;
    if (w.count >= MAX_WRONG) w.blockedUntil = now + BLOCK_MS;
    this.wrong.set(phone, w);
    return 'wrong';
  }
}
