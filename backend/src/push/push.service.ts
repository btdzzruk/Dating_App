import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH = 100; // Expo nhận tối đa 100 tin mỗi request
const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export const isExpoPushToken = (t: string) => TOKEN_RE.test(t);

/** Dữ liệu đi kèm để app biết bấm vào thông báo thì mở màn nào. */
export type PushData =
  | { type: 'message'; matchId: string; userId: string; name: string; photo: string | null }
  | { type: 'match'; matchId: string; userId: string; name: string; photo: string | null }
  | { type: 'like' }
  | { type: 'verification' };

export interface PushMessage {
  title: string;
  body: string;
  data: PushData;
}

interface Ticket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/** Cắt ngắn cho vừa màn hình khoá (và giữ payload dưới giới hạn 4 KB). */
export const preview = (text: string, max = 100) => {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/**
 * Gửi push qua Expo Push Service (miễn phí, không cần SDK). Không bao giờ ném lỗi ra ngoài:
 * push hỏng không được làm hỏng hành động chính (gửi tin, tương hợp…).
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(private readonly db: DatabaseService) {}

  async register(userId: string, token: string, platform: string) {
    await this.db.query(
      `INSERT INTO push_tokens (token, user_id, platform) VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE SET user_id = $2, platform = $3, updated_at = now()`,
      [token, userId, platform],
    );
    return { ok: true };
  }

  /** Chỉ xoá mã của chính mình, để không ai gỡ được mã của người khác. */
  async unregister(userId: string, token: string) {
    await this.db.query(`DELETE FROM push_tokens WHERE token = $1 AND user_id = $2`, [token, userId]);
    return { ok: true };
  }

  async send(userId: string, msg: PushMessage) {
    try {
      const rows = await this.db.query<{ token: string }>(`SELECT token FROM push_tokens WHERE user_id = $1`, [userId]);
      if (!rows.length) return;
      const tokens = rows.map((r) => r.token);
      for (let i = 0; i < tokens.length; i += BATCH) await this.deliver(tokens.slice(i, i + BATCH), msg);
    } catch (e) {
      this.logger.warn(`Không gửi được push: ${(e as Error).message}`);
    }
  }

  private async deliver(tokens: string[], msg: PushMessage) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(
        tokens.map((to) => ({ to, ...msg, sound: 'default', channelId: 'default', priority: 'high' })),
      ),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Expo trả về ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const { data } = (await res.json()) as { data: Ticket[] };
    // Máy đã gỡ app / tắt thông báo hẳn → bỏ mã đó, khỏi gửi lại
    const dead = tokens.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered');
    if (dead.length) await this.db.query(`DELETE FROM push_tokens WHERE token = ANY($1::text[])`, [dead]);
    for (const t of data) {
      if (t.status === 'error' && t.details?.error !== 'DeviceNotRegistered') {
        this.logger.warn(`Push lỗi: ${t.details?.error ?? ''} ${t.message ?? ''}`);
      }
    }
  }
}
