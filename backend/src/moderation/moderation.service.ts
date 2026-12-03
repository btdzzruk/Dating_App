import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LocksService } from '../auth/locks.service.js';
import { ChatGateway } from '../chat/chat.gateway.js';
import { DatabaseService } from '../database/database.service.js';
import { ONLINE_SQL, UsersService } from '../users/users.service.js';

const VN_TZ = 'Asia/Ho_Chi_Minh';
const PAGE_SIZE = 30;

export const USER_FILTERS = ['all', 'verified', 'unverified', 'locked', 'hidden', 'incomplete', 'reported', 'online'] as const;
export const USER_SORTS = ['recent', 'active', 'reported', 'name'] as const;
type UserFilter = (typeof USER_FILTERS)[number];
type UserSort = (typeof USER_SORTS)[number];
export interface UserQuery {
  q?: string;
  filter: UserFilter;
  sort: UserSort;
  offset: number;
}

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
    private readonly userService: UsersService,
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

  /** Số liệu cho tab Tổng quan. "Hôm nay" tính theo giờ Việt Nam. */
  async stats() {
    const today = `(date_trunc('day', now() AT TIME ZONE '${VN_TZ}') AT TIME ZONE '${VN_TZ}')`;
    const totals = await this.db.one(
      `SELECT
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM users WHERE created_at >= ${today}) AS new_today,
         (SELECT count(*)::int FROM users WHERE created_at >= now() - interval '7 days') AS new_7d,
         (SELECT count(*)::int FROM users u WHERE ${ONLINE_SQL}) AS online,
         (SELECT count(*)::int FROM users WHERE last_active >= now() - interval '24 hours') AS active_24h,
         (SELECT count(*)::int FROM users WHERE verified) AS verified,
         (SELECT count(*)::int FROM users WHERE locked_at IS NOT NULL) AS locked,
         (SELECT count(*)::int FROM users WHERE hidden) AS hidden,
         (SELECT count(*)::int FROM users WHERE name IS NULL) AS incomplete,
         (SELECT count(*)::int FROM matches WHERE unmatched_at IS NULL) AS matches,
         (SELECT count(*)::int FROM matches WHERE created_at >= now() - interval '7 days') AS matches_7d,
         (SELECT count(*)::int FROM messages WHERE created_at >= ${today}) AS messages_today,
         (SELECT count(*)::int FROM messages WHERE created_at >= now() - interval '7 days') AS messages_7d,
         (SELECT count(*)::int FROM swipes WHERE type IN ('like', 'super') AND created_at >= ${today}) AS likes_today,
         (SELECT count(DISTINCT to_id)::int FROM reports WHERE status = 'open') AS reported_users,
         (SELECT count(*)::int FROM verifications WHERE status = 'pending') AS pending_verifications`,
    );
    const signups = await this.db.query(
      `SELECT to_char(d, 'DD/MM') AS day,
              (SELECT count(*)::int FROM users
               WHERE (created_at AT TIME ZONE '${VN_TZ}')::date = d::date) AS count
       FROM generate_series((now() AT TIME ZONE '${VN_TZ}')::date - 13, (now() AT TIME ZONE '${VN_TZ}')::date, interval '1 day') d
       ORDER BY d`,
    );
    return { ...totals, signups };
  }

  /** Danh sách mọi người dùng cho tab Người dùng, mỗi lần một trang. */
  async users({ q, filter, sort, offset }: UserQuery) {
    const where: string[] = [];
    const params: unknown[] = [];
    const search = q?.trim();
    if (search) {
      // Tìm theo tên (không phân biệt hoa thường) hoặc một phần số điện thoại. Ký tự % _ gõ vào được tìm đúng như chữ
      params.push(`%${search.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
      where.push(`(u.name ILIKE $${params.length} OR u.phone LIKE $${params.length})`);
    }
    const FILTERS: Record<UserFilter, string | null> = {
      all: null,
      verified: 'u.verified',
      unverified: 'NOT u.verified',
      locked: 'u.locked_at IS NOT NULL',
      hidden: 'u.hidden',
      incomplete: 'u.name IS NULL',
      reported: `EXISTS (SELECT 1 FROM reports r WHERE r.to_id = u.id AND r.status = 'open')`,
      online: ONLINE_SQL,
    };
    const cond = FILTERS[filter];
    if (cond) where.push(cond);
    const ORDER: Record<UserSort, string> = {
      recent: 'u.created_at DESC',
      active: 'u.last_active DESC',
      reported: 'open_reporters DESC, u.created_at DESC',
      name: 'u.name ASC NULLS LAST',
    };
    params.push(PAGE_SIZE + 1, offset);
    const rows = await this.db.query(
      `SELECT ${ADMIN_USER_COLUMNS}, u.gender, u.hidden, u.last_active, u.locked_at, u.lock_reason,
              ${ONLINE_SQL} AS online, (u.name IS NULL) AS incomplete,
              COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.position)
                        FROM photos p WHERE p.user_id = u.id), '[]') AS photo_items,
              (SELECT count(*)::int FROM matches m
               WHERE (m.user_a = u.id OR m.user_b = u.id) AND m.unmatched_at IS NULL) AS matches,
              (SELECT count(*)::int FROM swipes s WHERE s.to_id = u.id AND s.type IN ('like', 'super')) AS likes_received,
              (SELECT count(*)::int FROM messages x WHERE x.sender_id = u.id) AS messages_sent,
              (SELECT count(DISTINCT r.from_id)::int FROM reports r WHERE r.to_id = u.id AND r.status = 'open') AS open_reporters
       FROM users u
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY ${ORDER[sort]}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
  }

  /** Xoá một ảnh vi phạm của người dùng. */
  async deletePhoto(userId: string, photoId: string) {
    await this.userService.deletePhoto(userId, photoId);
    return { ok: true };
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
