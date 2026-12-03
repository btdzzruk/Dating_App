import { ForbiddenException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { ONLINE_SQL, PUBLIC_PROFILE_COLUMNS } from '../users/users.service.js';

export interface Message {
  id: string;
  match_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
}

@Injectable()
export class ChatService {
  constructor(private readonly db: DatabaseService) {}

  /** Trả về id người còn lại trong match, hoặc lỗi nếu user không thuộc match / đã huỷ match / người kia bị khoá. */
  async assertMember(userId: string, matchId: string): Promise<string> {
    const m = await this.db.one<{ other_id: string }>(
      `SELECT o.id AS other_id
       FROM matches m JOIN users o ON o.id = CASE WHEN m.user_a = $2 THEN m.user_b ELSE m.user_a END
       WHERE m.id = $1 AND m.unmatched_at IS NULL AND (m.user_a = $2 OR m.user_b = $2) AND o.locked_at IS NULL`,
      [matchId, userId],
    );
    if (!m) throw new ForbiddenException('Không thuộc cuộc trò chuyện này');
    return m.other_id;
  }

  /** Danh sách match cho màn hình Trò chuyện (cả "Tương hợp gần đây" và hội thoại). */
  listMatches(userId: string) {
    return this.db.query(
      `SELECT m.id AS match_id, m.created_at AS matched_at,
              row_to_json(other) AS user,
              row_to_json(last) AS last_message,
              (SELECT count(*)::int FROM messages x
                WHERE x.match_id = m.id AND x.sender_id <> $1 AND x.read_at IS NULL) AS unread
       FROM matches m
       CROSS JOIN LATERAL (
         SELECT ${PUBLIC_PROFILE_COLUMNS} FROM users u
         WHERE u.id = CASE WHEN m.user_a = $1 THEN m.user_b ELSE m.user_a END AND u.locked_at IS NULL
       ) other
       LEFT JOIN LATERAL (
         SELECT id, sender_id, content, created_at FROM messages
         WHERE match_id = m.id ORDER BY created_at DESC LIMIT 1
       ) last ON TRUE
       WHERE (m.user_a = $1 OR m.user_b = $1) AND m.unmatched_at IS NULL
       ORDER BY COALESCE(last.created_at, m.created_at) DESC`,
      [userId],
    );
  }

  /** Trạng thái của người kia. Thời điểm hoạt động cụ thể chỉ người đang tương hợp mới xem được. */
  async presence(userId: string, matchId: string) {
    const otherId = await this.assertMember(userId, matchId);
    return this.db.one<{ userId: string; online: boolean; last_active: string }>(
      `SELECT u.id AS "userId", ${ONLINE_SQL} AS online, u.last_active FROM users u WHERE u.id = $1`,
      [otherId],
    );
  }

  /**
   * Một trang tin nhắn, cũ → mới. `before` là id tin cũ nhất đang có. Dùng id chứ không dùng thời gian:
   * created_at chính xác tới micro giây nhưng ra JSON chỉ còn mili giây, so sánh lại sẽ sót tin.
   */
  async listMessages(userId: string, matchId: string, before?: string, limit = 30) {
    await this.assertMember(userId, matchId);
    const rows = await this.db.query<Message>(
      `SELECT * FROM messages
       WHERE match_id = $1
         AND ($2::uuid IS NULL
              OR (created_at, id) < (SELECT c.created_at, c.id FROM messages c WHERE c.id = $2 AND c.match_id = $1))
       ORDER BY created_at DESC, id DESC LIMIT $3`,
      [matchId, before ?? null, limit],
    );
    return rows.reverse();
  }

  async send(userId: string, matchId: string, content: string) {
    const recipientId = await this.assertMember(userId, matchId);
    const message = await this.db.one<Message>(
      `INSERT INTO messages (match_id, sender_id, content) VALUES ($1, $2, $3) RETURNING *`,
      [matchId, userId, content.trim()],
    );
    return { message: message!, recipientId };
  }

  /** Tên + ảnh đại diện để hiện trên thông báo push. */
  pushProfile(userId: string) {
    return this.db.one<{ name: string; photo: string | null }>(
      `SELECT u.name, (SELECT p.url FROM photos p WHERE p.user_id = u.id ORDER BY p.position LIMIT 1) AS photo
       FROM users u WHERE u.id = $1`,
      [userId],
    );
  }

  async markRead(userId: string, matchId: string) {
    const otherId = await this.assertMember(userId, matchId);
    await this.db.query(
      `UPDATE messages SET read_at = now()
       WHERE match_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
      [matchId, userId],
    );
    return { otherId };
  }

  async unmatch(userId: string, matchId: string) {
    const otherId = await this.assertMember(userId, matchId);
    await this.db.query(`UPDATE matches SET unmatched_at = now() WHERE id = $1`, [matchId]);
    return { otherId };
  }
}
