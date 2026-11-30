import { Injectable, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export const lockedMessage = (reason: string | null) =>
  `Tài khoản của bạn đã bị khoá${reason ? `. Lý do: ${reason}` : ''}. Nếu cho rằng có nhầm lẫn, hãy liên hệ hỗ trợ.`;

/**
 * Các tài khoản đang bị khoá, giữ trong RAM vì mọi request đều phải kiểm tra (hỏi database mỗi lần thì quá chậm).
 * Nạp xong mới nhận request: nạp lỗi thì server không khởi động, tránh để lọt tài khoản bị khoá.
 * TODO: chuyển sang Redis khi chạy nhiều instance
 */
@Injectable()
export class LocksService implements OnModuleInit {
  private readonly locked = new Map<string, string | null>();

  constructor(private readonly db: DatabaseService) {}

  async onModuleInit() {
    const rows = await this.db.query<{ id: string; lock_reason: string | null }>(
      `SELECT id, lock_reason FROM users WHERE locked_at IS NOT NULL`,
    );
    for (const r of rows) this.locked.set(r.id, r.lock_reason);
  }

  add(userId: string, reason: string) {
    this.locked.set(userId, reason);
  }

  remove(userId: string) {
    this.locked.delete(userId);
  }

  /** Thông báo cho người bị khoá, hoặc null nếu tài khoản bình thường. */
  messageFor(userId: string): string | null {
    return this.locked.has(userId) ? lockedMessage(this.locked.get(userId) ?? null) : null;
  }
}
