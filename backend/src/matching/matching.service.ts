import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ChatGateway } from '../chat/chat.gateway.js';
import { DatabaseService } from '../database/database.service.js';
import { addNotification } from '../notifications/notifications.service.js';
import { PUBLIC_PROFILE_COLUMNS } from '../users/users.service.js';
import { dailyLikeQuota, takeDailyLike } from './daily-likes.js';

export type SwipeType = 'like' | 'pass' | 'super';

const PROFILE_GONE = 'Hồ sơ này không còn nữa';

@Injectable()
export class MatchingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly gateway: ChatGateway,
  ) {}

  /**
   * Ghi nhận một lượt vuốt. Nếu là like và người kia đã like mình trước đó → tạo match,
   * báo realtime cho cả hai. Nếu chỉ là like một chiều → báo "like:new" cho người nhận.
   * likesLeft chỉ có khi lượt này tốn một lượt thích trong ngày.
   */
  async swipe(userId: string, targetId: string, type: SwipeType) {
    if (userId === targetId) throw new BadRequestException();

    let likesLeft: number | undefined;
    const matchId = await this.db.tx(async (c) => {
      // Người kia có thể vừa xoá tài khoản, bị khoá, chặn hoặc huỷ tương hợp trong lúc hồ sơ còn mở trên máy mình.
      // Đã huỷ tương hợp thì không tương hợp lại được. Trả lỗi giống nhau để không lộ lý do.
      const target = await c.query(
        `SELECT 1 FROM users u
         WHERE u.id = $2 AND u.locked_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = $1 AND b.to_id = $2)
                                                    OR (b.from_id = $2 AND b.to_id = $1))
           AND NOT EXISTS (SELECT 1 FROM matches m
                           WHERE m.user_a = LEAST($1::uuid, $2::uuid) AND m.user_b = GREATEST($1::uuid, $2::uuid)
                             AND m.unmatched_at IS NOT NULL)
         FOR KEY SHARE OF u`,
        [userId, targetId],
      );
      if (!target.rowCount) throw new NotFoundException(PROFILE_GONE);

      // Gửi lại lượt thích cũ (vd. thử lại sau khi mất mạng) thì không tốn thêm lượt
      if (type !== 'pass') {
        const liked = await c.query(
          `SELECT 1 FROM swipes WHERE from_id = $1 AND to_id = $2 AND type IN ('like', 'super')`,
          [userId, targetId],
        );
        if (!liked.rowCount) likesLeft = await takeDailyLike(c, userId);
      }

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
      if (!mutual.rowCount) {
        await addNotification(c, targetId, { type: 'like', payload: { userId } });
        return null;
      }

      const res = await c.query<{ id: string }>(
        `INSERT INTO matches (user_a, user_b) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid))
         ON CONFLICT (user_a, user_b) DO UPDATE SET created_at = now() WHERE matches.unmatched_at IS NULL
         RETURNING id`,
        [userId, targetId],
      );
      // Match bị huỷ đúng lúc đang xử lý → không có dòng nào trả về, huỷ luôn lượt vuốt này
      if (!res.rowCount) throw new NotFoundException(PROFILE_GONE);
      const id = res.rows[0].id;
      // Người vừa vuốt thấy kết quả ngay trên màn hình, chỉ cần báo cho người kia
      await addNotification(c, targetId, { type: 'match', payload: { userId, matchId: id } });
      return id;
    });

    if (matchId) {
      const [me, them] = await Promise.all([this.profile(userId), this.profile(targetId)]);
      this.gateway.emitToUser(targetId, 'match:new', { matchId, user: me });
      this.gateway.emitToUser(userId, 'match:new', { matchId, user: them });
      if (me) {
        const name = me.name as string;
        const photo = ((me.photos as string[] | undefined) ?? [])[0] ?? null;
        this.gateway.pushIfOffline(targetId, {
          title: 'Tương hợp mới 💞',
          body: `Bạn và ${name} đã thích nhau. Gửi lời chào ngay nhé!`,
          data: { type: 'match', matchId, userId, name, photo },
        });
      }
      return { matched: true, matchId, user: them, likesLeft };
    }
    if (type !== 'pass') {
      this.gateway.emitToUser(targetId, 'like:new', { fromId: userId });
      // Không nêu tên: người kia xem ai trong tab Lượt thích. Thích lại người đã thích rồi thì không báo nữa
      if (likesLeft !== undefined) this.gateway.pushIfOffline(targetId, {
        title: type === 'super' ? 'Có người siêu thích bạn ⭐' : 'Có người vừa thích bạn 💜',
        body: 'Mở mơ. để xem đó là ai nhé.',
        data: { type: 'like' },
      });
    }
    return { matched: false, likesLeft };
  }

  quota(userId: string) {
    return dailyLikeQuota(this.db, userId);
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
       WHERE s.to_id = $1 AND s.type IN ('like', 'super') AND u.locked_at IS NULL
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
