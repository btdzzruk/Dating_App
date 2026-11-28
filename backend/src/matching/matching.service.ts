import { BadRequestException, Injectable } from '@nestjs/common';
import { ChatGateway } from '../chat/chat.gateway.js';
import { DatabaseService } from '../database/database.service.js';
import { PUBLIC_PROFILE_COLUMNS } from '../users/users.service.js';

export type SwipeType = 'like' | 'pass' | 'super';

@Injectable()
export class MatchingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly gateway: ChatGateway,
  ) {}

  /**
   * Ghi nhận một lượt vuốt. Nếu là like và người kia đã like mình trước đó → tạo match,
   * báo realtime cho cả hai. Nếu chỉ là like một chiều → báo "like:new" cho người nhận.
   */
  async swipe(userId: string, targetId: string, type: SwipeType) {
    if (userId === targetId) throw new BadRequestException();

    const matchId = await this.db.tx(async (c) => {
      await c.query(
        `INSERT INTO swipes (from_id, to_id, type) VALUES ($1, $2, $3)
         ON CONFLICT (from_id, to_id) DO UPDATE SET type = $3, created_at = now()`,
        [userId, targetId, type],
      );
      // Người kia đã thích mình → đánh dấu đã xem
      await c.query(`UPDATE swipes SET seen = TRUE WHERE from_id = $2 AND to_id = $1`, [userId, targetId]);

      if (type === 'pass') return null;

      const mutual = await c.query(
        `SELECT 1 FROM swipes WHERE from_id = $2 AND to_id = $1 AND type IN ('like', 'super')`,
        [userId, targetId],
      );
      if (!mutual.rowCount) return null;

      const res = await c.query<{ id: string }>(
        `INSERT INTO matches (user_a, user_b) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid))
         ON CONFLICT (user_a, user_b) DO UPDATE SET unmatched_at = NULL, created_at = now()
         RETURNING id`,
        [userId, targetId],
      );
      return res.rows[0].id;
    });

    if (matchId) {
      const [me, them] = await Promise.all([this.profile(userId), this.profile(targetId)]);
      this.gateway.emitToUser(targetId, 'match:new', { matchId, user: me });
      this.gateway.emitToUser(userId, 'match:new', { matchId, user: them });
      // TODO: push notification "Bạn có một tương hợp mới"
      return { matched: true, matchId, user: them };
    }
    if (type !== 'pass') {
      this.gateway.emitToUser(targetId, 'like:new', { fromId: userId });
    }
    return { matched: false };
  }

  /** Màn hình "Lượt thích": những người đã thích mình mà mình chưa phản hồi. */
  likesReceived(userId: string, sort: 'recent' | 'nearby') {
    const order = sort === 'nearby' ? 'distance_km ASC NULLS LAST' : 's.created_at DESC';
    return this.db.query(
      `SELECT ${PUBLIC_PROFILE_COLUMNS},
              s.type AS like_type, NOT s.seen AS is_new, s.created_at AS liked_at,
              round((ST_Distance(u.location, me.location) / 1000)::numeric, 1)::float AS distance_km
       FROM swipes s
       JOIN users u ON u.id = s.from_id
       JOIN users me ON me.id = $1
       WHERE s.to_id = $1 AND s.type IN ('like', 'super')
         AND NOT EXISTS (SELECT 1 FROM swipes mine WHERE mine.from_id = $1 AND mine.to_id = s.from_id)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = $1 AND b.to_id = u.id) OR (b.from_id = u.id AND b.to_id = $1))
       ORDER BY ${order}`,
      [userId],
    );
  }

  async markLikesSeen(userId: string) {
    await this.db.query(`UPDATE swipes SET seen = TRUE WHERE to_id = $1 AND seen = FALSE`, [userId]);
    return { ok: true };
  }

  private profile(userId: string) {
    return this.db.one(`SELECT ${PUBLIC_PROFILE_COLUMNS} FROM users u WHERE u.id = $1`, [userId]);
  }
}
