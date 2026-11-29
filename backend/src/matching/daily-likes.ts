import { ForbiddenException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service.js';

/** Mỗi tài khoản được thích / siêu thích tối đa chừng này người mỗi ngày. Bỏ qua không tốn lượt. */
export const DAILY_LIKE_LIMIT = 100;

/** Reset lúc 00:00 giờ Việt Nam, không phụ thuộc múi giờ của server hay điện thoại. */
const TZ = `'Asia/Ho_Chi_Minh'`;
const TODAY = `(now() AT TIME ZONE ${TZ})::date`;

/**
 * Trừ một lượt, trả về số lượt còn lại; hết lượt → 403 (429 dành cho vuốt quá nhanh).
 * Chạy trong transaction của lượt vuốt: vuốt lỗi thì lượt được trả lại. Một câu lệnh duy nhất nên
 * nhiều yêu cầu cùng lúc cũng không vượt giới hạn.
 */
export async function takeDailyLike(c: PoolClient, userId: string): Promise<number> {
  // So sánh >= để yêu cầu bắt đầu trước nửa đêm nhưng chạy xong sau đó không kéo bộ đếm về ngày cũ
  const res = await c.query<{ used: number }>(
    `INSERT INTO daily_likes AS d (user_id, day, used) VALUES ($1, ${TODAY}, 1)
     ON CONFLICT (user_id) DO UPDATE
       SET used = CASE WHEN d.day >= EXCLUDED.day THEN d.used + 1 ELSE 1 END,
           day = GREATEST(d.day, EXCLUDED.day)
       WHERE d.day < EXCLUDED.day OR d.used < $2
     RETURNING used`,
    [userId, DAILY_LIKE_LIMIT],
  );
  if (!res.rowCount) {
    throw new ForbiddenException(`Bạn đã dùng hết ${DAILY_LIKE_LIMIT} lượt thích hôm nay. Lượt mới sẽ có lúc 00:00.`);
  }
  return DAILY_LIKE_LIMIT - res.rows[0].used;
}

/** resetsInSec: số giây còn lại tới 00:00, để app không phải dựa vào đồng hồ điện thoại. */
export async function dailyLikeQuota(db: DatabaseService, userId: string) {
  const row = await db.one<{ used: number; resets_in: number }>(
    `SELECT COALESCE((SELECT used FROM daily_likes WHERE user_id = $1 AND day = ${TODAY}), 0) AS used,
            ceil(EXTRACT(EPOCH FROM ((${TODAY} + 1)::timestamp AT TIME ZONE ${TZ}) - now()))::int AS resets_in`,
    [userId],
  );
  return { limit: DAILY_LIKE_LIMIT, remaining: DAILY_LIKE_LIMIT - row!.used, resetsInSec: row!.resets_in };
}
