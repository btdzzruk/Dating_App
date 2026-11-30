import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { ONLINE_SQL } from '../users/users.service.js';

type NewNotification =
  | { type: 'like'; payload: { userId: string } }
  | { type: 'match'; payload: { userId: string; matchId: string } }
  | { type: 'verification'; payload: { verificationId: string } };

/**
 * Ghi một thông báo trong cùng transaction với hành động gây ra nó.
 * Nội dung trùng thì bỏ qua: thích → bỏ qua → thích lại chỉ báo một lần.
 */
export async function addNotification(c: PoolClient, userId: string, n: NewNotification) {
  await c.query(
    `INSERT INTO notifications (user_id, type, payload)
     SELECT $1::uuid, $2::varchar, $3::jsonb
     WHERE NOT EXISTS (SELECT 1 FROM notifications
                       WHERE user_id = $1::uuid AND type = $2::varchar AND payload = $3::jsonb)`,
    [userId, n.type, JSON.stringify(n.payload)],
  );
}

/**
 * Chỉ các thông báo còn ý nghĩa: ẩn khi người kia đã xoá tài khoản / bị khoá / bị chặn, match đã huỷ,
 * hoặc lượt thích đã rút lại hay mình đã phản hồi (giống màn Lượt thích).
 */
const VISIBLE = `
  FROM notifications n
  LEFT JOIN users u ON u.id = (n.payload->>'userId')::uuid AND u.locked_at IS NULL
  LEFT JOIN matches m ON m.id = (n.payload->>'matchId')::uuid AND m.unmatched_at IS NULL
  LEFT JOIN verifications v ON v.id = (n.payload->>'verificationId')::uuid
  WHERE n.user_id = $1
    AND CASE n.type
      WHEN 'verification' THEN v.id IS NOT NULL
      WHEN 'match' THEN u.id IS NOT NULL AND m.id IS NOT NULL
      WHEN 'like' THEN
        EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = u.id AND s.to_id = $1 AND s.type IN ('like', 'super'))
        AND NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $1 AND s.to_id = u.id)
      ELSE FALSE
    END
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = $1 AND b.to_id = u.id)
                                             OR (b.from_id = u.id AND b.to_id = $1))`;

@Injectable()
export class NotificationsService {
  constructor(private readonly db: DatabaseService) {}

  list(userId: string) {
    return this.db.query(
      `SELECT n.id, n.type, n.read, n.created_at,
              u.id AS user_id, u.name, ${ONLINE_SQL} AS online,
              (SELECT p.url FROM photos p WHERE p.user_id = u.id ORDER BY p.position LIMIT 1) AS photo,
              m.id AS match_id, v.status AS verification_status, v.reject_reason
       ${VISIBLE}
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [userId],
    );
  }

  async unreadCount(userId: string) {
    const row = await this.db.one<{ count: number }>(`SELECT count(*)::int AS count ${VISIBLE} AND NOT n.read`, [userId]);
    return { count: row!.count };
  }

  async markAllRead(userId: string) {
    await this.db.query(`UPDATE notifications SET read = TRUE WHERE user_id = $1 AND NOT read`, [userId]);
    return { ok: true };
  }
}
