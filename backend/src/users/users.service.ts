import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { compatibilityScore } from './compatibility.js';
import { MAX_PHOTOS, removePhoto, removePrivate, savePhoto } from './photo-storage.js';

/**
 * "Đang hoạt động" (alias bảng users phải là u): app đang kết nối và heartbeat còn mới. Server gửi heartbeat
 * mỗi phút, nên nếu server tắt đột ngột thì trạng thái cũ tự hết hạn sau 2 phút.
 */
export const ONLINE_SQL = `(u.connected AND u.last_active > now() - interval '2 minutes')`;

/** Các cột hồ sơ công khai, dùng chung cho nhiều truy vấn (alias bảng users phải là u). */
export const PUBLIC_PROFILE_COLUMNS = `
  u.id, u.name, u.job, u.bio, u.city, u.intent, u.verified,
  date_part('year', age(u.birthdate))::int AS age,
  ${ONLINE_SQL} AS online,
  COALESCE((SELECT array_agg(p.url ORDER BY p.position) FROM photos p WHERE p.user_id = u.id), '{}') AS photos,
  COALESCE((SELECT array_agg(i.name ORDER BY i.name) FROM user_interests ui
            JOIN interests i ON i.id = ui.interest_id WHERE ui.user_id = u.id), '{}') AS interests`;

export interface UpdateProfile {
  name?: string;
  birthdate?: string;
  gender?: 'male' | 'female' | 'other';
  bio?: string;
  job?: string;
  city?: string;
  intent?: 'serious' | 'casual' | 'friends' | 'unsure';
  interests?: string[];
  hidden?: boolean;
  acceptTerms?: boolean;
}

interface Candidate {
  id: string;
  distance_km: number | null;
  interests: string[];
  intent: string | null;
  [key: string]: unknown;
}

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  async getMe(userId: string) {
    const me = await this.db.one(
      `SELECT ${PUBLIC_PROFILE_COLUMNS}, u.phone, to_char(u.birthdate, 'YYYY-MM-DD') AS birthdate, u.gender,
              u.hidden, u.terms_accepted_at,
              COALESCE((SELECT json_agg(json_build_object('id', p.id, 'url', p.url) ORDER BY p.position)
                        FROM photos p WHERE p.user_id = u.id), '[]') AS photo_items,
              row_to_json(pr) AS preferences
       FROM users u LEFT JOIN preferences pr ON pr.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );
    if (!me) throw new NotFoundException();
    return me;
  }

  async updateMe(userId: string, data: UpdateProfile) {
    const { interests, acceptTerms, ...fields } = data;
    await this.db.tx(async (c) => {
      const keys = Object.keys(fields) as (keyof typeof fields)[];
      if (keys.length) {
        const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
        await c.query(`UPDATE users SET ${sets} WHERE id = $1`, [userId, ...keys.map((k) => fields[k])]);
      }
      if (interests) {
        await c.query(`DELETE FROM user_interests WHERE user_id = $1`, [userId]);
        await c.query(
          `INSERT INTO user_interests (user_id, interest_id)
           SELECT $1, id FROM interests WHERE name = ANY($2)`,
          [userId, interests],
        );
      }
      if (acceptTerms) {
        await c.query(
          `UPDATE users SET terms_accepted_at = COALESCE(terms_accepted_at, now()) WHERE id = $1`,
          [userId],
        );
      }
      await c.query(
        `INSERT INTO preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
        [userId],
      );
    });
    return this.getMe(userId);
  }

  async updatePreferences(
    userId: string,
    p: { ageMin: number; ageMax: number; maxDistanceKm: number; showGender?: string[] },
  ) {
    await this.db.query(
      `INSERT INTO preferences (user_id, age_min, age_max, max_distance_km, show_gender)
       VALUES ($1, $2, $3, $4, $5::gender[])
       ON CONFLICT (user_id) DO UPDATE SET age_min = $2, age_max = $3, max_distance_km = $4, show_gender = $5::gender[]`,
      [userId, p.ageMin, p.ageMax, p.maxDistanceKm, p.showGender ?? null],
    );
    return { ok: true };
  }

  async updateLocation(userId: string, lat: number, lng: number) {
    await this.db.query(
      `UPDATE users SET location = ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, last_active = now()
       WHERE id = $1`,
      [userId, lng, lat],
    );
    return { ok: true };
  }

  async clearLocation(userId: string) {
    await this.db.query(`UPDATE users SET location = NULL WHERE id = $1`, [userId]);
    return { ok: true };
  }

  async touch(userId: string) {
    await this.db.query(`UPDATE users SET last_active = now() WHERE id = $1`, [userId]);
  }

  /** Hồ sơ chi tiết người khác + quan hệ với người xem (đã match chưa, mình đã vuốt chưa, họ có thích mình không). */
  async getPublicProfile(viewerId: string, userId: string) {
    const profile = await this.db.one<Candidate & { my_swipe: string | null; liked_me: boolean; match_id: string | null }>(
      `SELECT ${PUBLIC_PROFILE_COLUMNS},
              round((ST_Distance(u.location, me.location) / 1000)::numeric, 1)::float AS distance_km,
              (SELECT s.type FROM swipes s WHERE s.from_id = $1 AND s.to_id = $2) AS my_swipe,
              EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = $2 AND s.to_id = $1 AND s.type IN ('like', 'super')) AS liked_me,
              (SELECT m.id FROM matches m
                WHERE m.user_a = LEAST($1::uuid, $2::uuid) AND m.user_b = GREATEST($1::uuid, $2::uuid)
                  AND m.unmatched_at IS NULL) AS match_id
       FROM users u, users me
       WHERE u.id = $2 AND me.id = $1 AND u.id <> me.id AND u.name IS NOT NULL AND u.locked_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = $1 AND b.to_id = $2) OR (b.from_id = $2 AND b.to_id = $1))`,
      [viewerId, userId],
    );
    if (!profile) throw new NotFoundException('Không tìm thấy hồ sơ');

    const me = await this.db.one<{ intent: string | null; interests: string[]; max_distance_km: number }>(
      `SELECT u.intent, COALESCE(pr.max_distance_km, 30) AS max_distance_km,
              COALESCE((SELECT array_agg(i.name) FROM user_interests ui JOIN interests i ON i.id = ui.interest_id
                        WHERE ui.user_id = u.id), '{}') AS interests
       FROM users u LEFT JOIN preferences pr ON pr.user_id = u.id WHERE u.id = $1`,
      [viewerId],
    );
    return {
      ...profile,
      compatibility: compatibilityScore({
        myInterests: me!.interests,
        theirInterests: profile.interests,
        myIntent: me!.intent,
        theirIntent: profile.intent,
        distanceKm: profile.distance_km,
        maxDistanceKm: me!.max_distance_km,
      }),
    };
  }

  /**
   * Danh sách thẻ cho màn hình Khám phá: người mới trước, hết người mới thì quay vòng những người
   * đã bỏ qua (bỏ qua lâu nhất trước). Không hiện lại người đã thích, từng match, đã chặn hoặc đã báo cáo.
   */
  async discover(userId: string, limit: number) {
    const me = await this.db.one<{ intent: string | null; interests: string[]; max_distance_km: number }>(
      `SELECT u.intent, COALESCE(pr.max_distance_km, 30) AS max_distance_km,
              COALESCE((SELECT array_agg(i.name) FROM user_interests ui JOIN interests i ON i.id = ui.interest_id
                        WHERE ui.user_id = u.id), '{}') AS interests
       FROM users u LEFT JOIN preferences pr ON pr.user_id = u.id WHERE u.id = $1`,
      [userId],
    );
    if (!me) throw new NotFoundException();

    const candidates = await this.db.query<Candidate>(
      `WITH me AS (
         SELECT u.id, u.location, u.gender,
                COALESCE(pr.age_min, 18) AS age_min, COALESCE(pr.age_max, 99) AS age_max,
                COALESCE(pr.max_distance_km, 30) AS max_km, pr.show_gender
         FROM users u LEFT JOIN preferences pr ON pr.user_id = u.id WHERE u.id = $1
       )
       SELECT ${PUBLIC_PROFILE_COLUMNS},
              round((ST_Distance(u.location, me.location) / 1000)::numeric, 1)::float AS distance_km
       FROM me
       JOIN users u ON u.id <> me.id
       LEFT JOIN swipes mine ON mine.from_id = me.id AND mine.to_id = u.id
       WHERE (mine.type IS NULL OR mine.type = 'pass')
         AND u.name IS NOT NULL
         AND NOT u.hidden
         AND u.locked_at IS NULL
         AND (me.show_gender IS NULL OR u.gender = ANY(me.show_gender))
         AND date_part('year', age(u.birthdate)) BETWEEN me.age_min AND me.age_max
         AND (me.location IS NULL OR u.location IS NULL OR ST_DWithin(u.location, me.location, me.max_km * 1000))
         AND NOT EXISTS (SELECT 1 FROM matches m
                         WHERE m.user_a = LEAST(me.id, u.id) AND m.user_b = GREATEST(me.id, u.id))
         AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.from_id = me.id AND r.to_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = me.id AND b.to_id = u.id)
                                                  OR (b.from_id = u.id AND b.to_id = me.id))
       ORDER BY mine.created_at ASC NULLS FIRST, u.last_active DESC, distance_km ASC NULLS LAST
       LIMIT $2`,
      [userId, limit],
    );

    return candidates.map((c) => ({
      ...c,
      compatibility: compatibilityScore({
        myInterests: me.interests,
        theirInterests: c.interests,
        myIntent: me.intent,
        theirIntent: c.intent,
        distanceKm: c.distance_km,
        maxDistanceKm: me.max_distance_km,
      }),
    }));
  }

  // ---------- Ảnh ----------

  async addPhoto(userId: string, buffer: Buffer, mime: string) {
    const count = await this.db.one<{ n: number }>(`SELECT count(*)::int AS n FROM photos WHERE user_id = $1`, [userId]);
    if (count!.n >= MAX_PHOTOS) throw new BadRequestException(`Tối đa ${MAX_PHOTOS} ảnh`);
    const url = await savePhoto(buffer, mime);
    await this.db.query(
      `INSERT INTO photos (user_id, url, position)
       VALUES ($1, $2, (SELECT COALESCE(max(position) + 1, 0) FROM photos WHERE user_id = $1))`,
      [userId, url],
    );
    return this.getMe(userId);
  }

  async deletePhoto(userId: string, photoId: string) {
    const photo = await this.db.one<{ url: string }>(
      `DELETE FROM photos WHERE id = $1 AND user_id = $2 RETURNING url`,
      [photoId, userId],
    );
    if (!photo) throw new NotFoundException('Không tìm thấy ảnh');
    await this.renumberPhotos(userId);
    await removePhoto(photo.url);
    return this.getMe(userId);
  }

  /** Đặt ảnh làm ảnh đại diện (vị trí 0), các ảnh khác giữ thứ tự. */
  async makePrimaryPhoto(userId: string, photoId: string) {
    const updated = await this.db.query(
      `UPDATE photos SET position = -1 WHERE id = $1 AND user_id = $2 RETURNING id`,
      [photoId, userId],
    );
    if (!updated.length) throw new NotFoundException('Không tìm thấy ảnh');
    await this.renumberPhotos(userId);
    return this.getMe(userId);
  }

  private async renumberPhotos(userId: string) {
    await this.db.query(
      `UPDATE photos p SET position = r.pos
       FROM (SELECT id, (row_number() OVER (ORDER BY position, created_at) - 1)::smallint AS pos
             FROM photos WHERE user_id = $1) r
       WHERE p.id = r.id`,
      [userId],
    );
  }

  // ---------- Tài khoản ----------

  /** Xoá vĩnh viễn tài khoản và mọi dữ liệu liên quan (match, tin nhắn, ảnh... qua ON DELETE CASCADE). */
  async deleteAccount(userId: string) {
    const photos = await this.db.query<{ url: string }>(`SELECT url FROM photos WHERE user_id = $1`, [userId]);
    const others = await this.db.query<{ other_id: string; match_id: string }>(
      `SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END AS other_id, id AS match_id
       FROM matches WHERE (user_a = $1 OR user_b = $1) AND unmatched_at IS NULL`,
      [userId],
    );
    const selfies = await this.db.query<{ selfie_file: string | null }>(
      `SELECT selfie_file FROM verifications WHERE user_id = $1 AND selfie_file IS NOT NULL`,
      [userId],
    );
    await this.db.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await Promise.all(photos.map((p) => removePhoto(p.url)));
    await Promise.all(selfies.map((v) => removePrivate(v.selfie_file)));
    return others;
  }

  // ---------- Chặn / báo cáo ----------

  listBlocked(userId: string) {
    return this.db.query(
      `SELECT u.id, u.name,
              (SELECT p.url FROM photos p WHERE p.user_id = u.id ORDER BY p.position LIMIT 1) AS photo,
              b.created_at AS blocked_at
       FROM blocks b JOIN users u ON u.id = b.to_id
       WHERE b.from_id = $1 ORDER BY b.created_at DESC`,
      [userId],
    );
  }

  async unblock(userId: string, targetId: string) {
    await this.db.query(`DELETE FROM blocks WHERE from_id = $1 AND to_id = $2`, [userId, targetId]);
    return { ok: true };
  }

  async block(userId: string, targetId: string) {
    // Trả về id match vừa bị huỷ (nếu có) để báo realtime cho người kia
    return this.db.tx(async (c) => {
      await c.query(`INSERT INTO blocks (from_id, to_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, targetId]);
      const res = await c.query<{ id: string }>(
        `UPDATE matches SET unmatched_at = now()
         WHERE user_a = LEAST($1::uuid, $2::uuid) AND user_b = GREATEST($1::uuid, $2::uuid) AND unmatched_at IS NULL
         RETURNING id`,
        [userId, targetId],
      );
      return { matchId: res.rows[0]?.id ?? null };
    });
  }

  async report(userId: string, targetId: string, reason: string) {
    await this.db.query(`INSERT INTO reports (from_id, to_id, reason) VALUES ($1, $2, $3)`, [userId, targetId, reason]);
    return { ok: true };
  }
}
