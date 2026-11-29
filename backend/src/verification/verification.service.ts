import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { addNotification } from '../notifications/notifications.service.js';
import { privatePath, removePrivate, savePrivate } from '../users/photo-storage.js';

/** Các tư thế ngẫu nhiên — chống dùng ảnh có sẵn trên mạng. */
export const POSES = [
  { id: 'peace', emoji: '✌️', text: 'Giơ hai ngón tay hình chữ V cạnh má' },
  { id: 'thumb', emoji: '👍', text: 'Giơ ngón cái lên cạnh mặt' },
  { id: 'chin', emoji: '🤔', text: 'Chạm ngón trỏ vào cằm' },
  { id: 'wave', emoji: '👋', text: 'Giơ bàn tay mở, lòng bàn tay hướng về camera' },
  { id: 'eye', emoji: '🙈', text: 'Lấy một tay che một bên mắt' },
] as const;

export type PoseId = (typeof POSES)[number]['id'];

interface VerificationRow {
  id: string;
  user_id: string;
  pose: PoseId;
  selfie_file: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reject_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const poseOf = (id: string) => POSES.find((p) => p.id === id);

@Injectable()
export class VerificationService {
  constructor(private readonly db: DatabaseService) {}

  randomPose() {
    return POSES[Math.floor(Math.random() * POSES.length)];
  }

  /** Trạng thái xác minh của tôi + một tư thế gợi ý cho lần gửi tiếp. */
  async status(userId: string) {
    const user = await this.db.one<{ verified: boolean; photos: number }>(
      `SELECT verified, (SELECT count(*)::int FROM photos WHERE user_id = $1) AS photos FROM users WHERE id = $1`,
      [userId],
    );
    if (!user) throw new NotFoundException();
    const latest = await this.db.one<VerificationRow>(
      `SELECT * FROM verifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [userId],
    );
    return {
      verified: user.verified,
      hasPhotos: user.photos > 0,
      latest: latest && {
        id: latest.id,
        status: latest.status,
        rejectReason: latest.reject_reason,
        createdAt: latest.created_at,
        pose: poseOf(latest.pose) ?? null,
      },
      nextPose: this.randomPose(),
    };
  }

  async submit(userId: string, buffer: Buffer, mime: string, poseId: string) {
    if (!poseOf(poseId)) throw new BadRequestException('Tư thế không hợp lệ');
    const s = await this.status(userId);
    if (s.verified) throw new BadRequestException('Tài khoản đã được xác minh');
    if (!s.hasPhotos) throw new BadRequestException('Hãy thêm ít nhất một ảnh hồ sơ trước khi xác minh');
    if (s.latest?.status === 'pending') throw new ConflictException('Yêu cầu trước đang chờ duyệt');

    const file = await savePrivate(buffer, mime);
    try {
      await this.db.query(`INSERT INTO verifications (user_id, pose, selfie_file) VALUES ($1, $2, $3)`, [
        userId,
        poseId,
        file,
      ]);
    } catch (err) {
      await removePrivate(file);
      // Gửi 2 lần cùng lúc → vướng unique index
      if ((err as { code?: string }).code === '23505') throw new ConflictException('Yêu cầu trước đang chờ duyệt');
      throw err;
    }
    return this.status(userId);
  }

  // ---------- Dành cho người duyệt ----------

  list(status: 'pending' | 'approved' | 'rejected') {
    return this.db.query(
      `SELECT v.id, v.pose, v.status, v.reject_reason, v.created_at, v.reviewed_at,
              (v.selfie_file IS NOT NULL) AS has_selfie,
              u.id AS user_id, u.name, u.phone, date_part('year', age(u.birthdate))::int AS age,
              COALESCE((SELECT array_agg(p.url ORDER BY p.position) FROM photos p WHERE p.user_id = u.id), '{}') AS photos
       FROM verifications v JOIN users u ON u.id = v.user_id
       WHERE v.status = $1
       ORDER BY v.created_at ${status === 'pending' ? 'ASC' : 'DESC'}
       LIMIT 100`,
      [status],
    ).then((rows) => rows.map((r) => ({ ...r, pose: poseOf(r.pose as string) ?? null })));
  }

  async selfiePath(id: string) {
    const row = await this.db.one<{ selfie_file: string | null }>(`SELECT selfie_file FROM verifications WHERE id = $1`, [id]);
    const p = row?.selfie_file ? privatePath(row.selfie_file) : null;
    if (!p) throw new NotFoundException('Không có ảnh selfie');
    return p;
  }

  /** Duyệt yêu cầu. Selfie bị xoá ngay sau khi có kết quả (chỉ giữ để đối chiếu). */
  async review(id: string, approve: boolean, reason?: string) {
    const row = await this.db.tx(async (c) => {
      const res = await c.query<VerificationRow>(
        `UPDATE verifications SET status = $2, reject_reason = $3, reviewed_at = now()
         WHERE id = $1 AND status = 'pending'
         RETURNING *`,
        [id, approve ? 'approved' : 'rejected', approve ? null : (reason ?? 'Ảnh selfie chưa khớp yêu cầu')],
      );
      const v = res.rows[0];
      if (!v) return null;
      if (approve) await c.query(`UPDATE users SET verified = TRUE WHERE id = $1`, [v.user_id]);
      await c.query(`UPDATE verifications SET selfie_file = NULL WHERE id = $1`, [id]);
      await addNotification(c, v.user_id, { type: 'verification', payload: { verificationId: id } });
      return v;
    });
    if (!row) throw new NotFoundException('Yêu cầu không tồn tại hoặc đã được duyệt');
    await removePrivate(row.selfie_file);
    return { userId: row.user_id, status: approve ? 'approved' : 'rejected', rejectReason: row.reject_reason };
  }
}
