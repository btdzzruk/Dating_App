import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LocksService } from '../auth/locks.service.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { DatabaseService } from '../database/database.service.js';

/** Thông tin chung của một người trên trang admin (alias bảng users phải là u). */
const ADMIN_USER_COLUMNS = `
  u.id, u.name, u.phone, u.bio, u.job, u.city, u.verified, u.created_at,
  date_part('year', age(u.birthdate))::int AS age,
  COALESCE((SELECT array_agg(p.url ORDER BY p.position) FROM photos p WHERE p.user_id = u.id), '{}') AS photos`;

@Injectable()
export class ModerationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly locks: LocksService,
    private readonly gateway: ChatGateway,
  ) {}

  /**
   * Báo cáo đang chờ, gộp theo người bị báo cáo, nhiều người báo cáo nhất lên trước. Đếm theo số NGƯỜI
   * chứ không theo số báo cáo, để một người gửi nhiều lần không đẩy được ai lên đầu.
   */
  openReports() {
    return this.db.query(
      `SELECT ${ADMIN_USER_COLUMNS}, o.reporters, o.total,
              (SELECT count(*)::int FROM reports d WHERE d.to_id = u.id AND d.status = 'dismissed') AS dismissed,
              (SELECT count(*)::int FROM reports d WHERE d.to_id = u.id AND d.status = 'actioned') AS actioned,
              (SELECT json_agg(x ORDER BY x.created_at DESC)
               FROM (SELECT r.id, r.reason, r.created_at, f.name AS from_name, f.phone AS from_phone
                     FROM reports r JOIN users f ON f.id = r.from_id
                     WHERE r.to_id = u.id AND r.status = 'open'
                     ORDER BY r.created_at DESC LIMIT 50) x) AS reports
       FROM (SELECT to_id, count(DISTINCT from_id)::int AS reporters, count(*)::int AS total, min(created_at) AS first_at
             FROM reports WHERE status = 'open' GROUP BY to_id) o
       JOIN users u ON u.id = o.to_id
       WHERE u.locked_at IS NULL
       ORDER BY o.reporters DESC, o.first_at ASC
       LIMIT 100`,
    );
  }

  lockedUsers() {
    return this.db.query(
      `SELECT ${ADMIN_USER_COLUMNS}, u.locked_at, u.lock_reason
       FROM users u WHERE u.locked_at IS NOT NULL
       ORDER BY u.locked_at DESC LIMIT 100`,
    );
  }

  /** Chỉ bỏ qua đúng các báo cáo admin đã nhìn thấy. Báo cáo mới gửi trong lúc đó vẫn còn chờ. */
  async dismiss(reportIds: string[]) {
    const rows = await this.db.query(
      `UPDATE reports SET status = 'dismissed', reviewed_at = now()
       WHERE id = ANY($1::uuid[]) AND status = 'open' RETURNING id`,
      [reportIds],
    );
    return { dismissed: rows.length };
  }

  /** Khoá tài khoản và đóng các báo cáo đang chờ. Có hiệu lực ngay trên mọi thiết bị của người đó. */
  async lock(userId: string, reason: string) {
    const matches = await this.db.tx(async (c) => {
      const res = await c.query(
        `UPDATE users SET locked_at = now(), lock_reason = $2 WHERE id = $1 AND locked_at IS NULL`,
        [userId, reason],
      );
      if (!res.rowCount) {
        const exists = await c.query(`SELECT 1 FROM users WHERE id = $1`, [userId]);
        if (!exists.rowCount) throw new NotFoundException('Tài khoản không còn nữa');
        throw new ConflictException('Tài khoản này đã bị khoá rồi');
      }
      await c.query(
        `UPDATE reports SET status = 'actioned', reviewed_at = now() WHERE to_id = $1 AND status = 'open'`,
        [userId],
      );
      const active = await c.query<{ id: string; other_id: string }>(
        `SELECT id, CASE WHEN user_a = $1 THEN user_b ELSE user_a END AS other_id
         FROM matches WHERE (user_a = $1 OR user_b = $1) AND unmatched_at IS NULL`,
        [userId],
      );
      return active.rows;
    });

    // Chặn trước rồi mới ngắt kết nối, để app có tự kết nối lại cũng không vào được
    this.locks.add(userId, reason);
    this.gateway.kickLocked(userId, this.locks.messageFor(userId)!);
    for (const m of matches) this.gateway.emitToUser(m.other_id, 'match:removed', { matchId: m.id });
    return { ok: true };
  }

  async unlock(userId: string) {
    const row = await this.db.one(
      `UPDATE users SET locked_at = NULL, lock_reason = NULL WHERE id = $1 AND locked_at IS NOT NULL RETURNING id`,
      [userId],
    );
    if (!row) throw new NotFoundException('Tài khoản không còn nữa hoặc không bị khoá');
    this.locks.remove(userId);
    return { ok: true };
  }
}
