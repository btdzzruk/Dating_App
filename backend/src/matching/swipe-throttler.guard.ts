import { Injectable } from '@nestjs/common';
import { seconds, ThrottlerGuard, type ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Chặn vuốt quá nhanh (spam / bot). Giới hạn số lượt thích mỗi ngày nằm ở daily-likes.ts.
 * Nới hơn giới hạn trong app (mobile/src/lib/swipe-limit.ts) để người dùng thật không bị chặn vì mạng trễ.
 * Bộ đếm nằm trong RAM: khi chạy nhiều instance cần chuyển sang Redis.
 */
export const SWIPE_THROTTLE: ThrottlerModuleOptions = {
  throttlers: [{ ttl: seconds(10), limit: 15, blockDuration: seconds(5) }],
  errorMessage: 'Bạn ấn quá nhanh. Chờ vài giây rồi thử lại nhé.',
};

/** Đếm theo tài khoản thay vì IP (nhiều người có thể chung Wi-Fi). Phải đặt sau AuthGuard. */
@Injectable()
export class SwipeThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return req.userId as string;
  }
}
