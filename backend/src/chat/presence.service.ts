import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface PresenceChange {
  userId: string;
  online: boolean;
  last_active: string;
}

/**
 * Ai đang mở app, dựa trên kết nối socket. Một người có thể mở trên nhiều thiết bị: chỉ offline khi
 * thiết bị cuối cùng ngắt. Kết nối nằm trong RAM, kết quả ghi vào users.connected để truy vấn SQL dùng.
 */
@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private readonly sockets = new Map<string, Set<string>>();
  private readonly queues = new Map<string, Promise<void>>();

  constructor(private readonly db: DatabaseService) {}

  add(userId: string, socketId: string, onChange: (p: PresenceChange) => void) {
    const set = this.sockets.get(userId) ?? new Set<string>();
    this.sockets.set(userId, set.add(socketId));
    return set.size === 1 ? this.sync(userId, onChange) : Promise.resolve();
  }

  remove(userId: string, socketId: string, onChange: (p: PresenceChange) => void) {
    const set = this.sockets.get(userId);
    if (!set?.delete(socketId) || set.size) return Promise.resolve();
    this.sockets.delete(userId);
    return this.sync(userId, onChange);
  }

  /** Đang mở app trên ít nhất một thiết bị (app ngắt socket khi chạy nền, nên chạy nền = không online). */
  isOnline(userId: string) {
    return this.sockets.has(userId);
  }

  /** Gọi định kỳ: giữ những người đang kết nối luôn "mới" (xem ONLINE_SQL). */
  async heartbeat() {
    const ids = [...this.sockets.keys()];
    if (!ids.length) return; // không ai online thì không đánh thức database
    await this.db
      .query(`UPDATE users SET connected = TRUE, last_active = now() WHERE id = ANY($1::uuid[])`, [ids])
      .catch((e: Error) => this.logger.warn(`Không cập nhật được trạng thái hoạt động: ${e.message}`));
  }

  /** Những người đang tương hợp với user này, chỉ họ mới được báo thay đổi trạng thái. */
  async matchedUserIds(userId: string): Promise<string[]> {
    const rows = await this.db.query<{ id: string }>(
      `SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END AS id
       FROM matches WHERE (user_a = $1 OR user_b = $1) AND unmatched_at IS NULL`,
      [userId],
    );
    return rows.map((r) => r.id);
  }

  /**
   * Ghi trạng thái hiện tại, lần lượt theo từng người. Trạng thái được đọc lúc chạy chứ không phải lúc
   * xếp hàng, nên ngắt rồi nối lại thật nhanh vẫn ra kết quả cuối đúng.
   */
  private sync(userId: string, onChange: (p: PresenceChange) => void): Promise<void> {
    const run = async () => {
      const online = this.sockets.has(userId);
      try {
        const row = await this.db.one<{ last_active: string }>(
          `UPDATE users SET connected = $2, last_active = now() WHERE id = $1 RETURNING last_active`,
          [userId, online],
        );
        if (row) onChange({ userId, online, last_active: row.last_active });
      } catch (e) {
        this.logger.warn(`Không ghi được trạng thái hoạt động: ${(e as Error).message}`);
      }
    };
    const next = (this.queues.get(userId) ?? Promise.resolve()).then(run);
    this.queues.set(userId, next);
    return next.finally(() => {
      if (this.queues.get(userId) === next) this.queues.delete(userId);
    });
  }
}
