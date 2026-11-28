import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { compatibilityScore } from './compatibility.js';

/** Người dùng được coi là "Đang hoạt động" nếu có hoạt động trong khoảng thời gian này. */
export const ONLINE_WINDOW = `interval '10 minutes'`;

/** Các cột hồ sơ công khai, dùng chung cho nhiều truy vấn (alias bảng users phải là u). */
export const PUBLIC_PROFILE_COLUMNS = `
  u.id, u.name, u.job, u.bio, u.city, u.intent, u.verified,
  date_part('year', age(u.birthdate))::int AS age,
  (u.last_active > now() - ${ONLINE_WINDOW}) AS online,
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
  photos?: string[];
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
      `SELECT ${PUBLIC_PROFILE_COLUMNS}, u.phone, u.birthdate, u.gender,
              row_to_json(pr) AS preferences
       FROM users u LEFT JOIN preferences pr ON pr.user_id = u.id
       WHERE u.id = $1`,
      [userId],
    );
    if (!me) throw new NotFoundException();
    return me;
  }

  async updateMe(userId: string, data: UpdateProfile) {
    const { interests, photos, ...fields } = data;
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
      if (photos) {
        // TODO: upload ảnh lên S3/R2 bằng presigned URL, ở đây chỉ nhận URL
        await c.query(`DELETE FROM photos WHERE user_id = $1`, [userId]);
        for (const [i, url] of photos.entries()) {
          await c.query(`INSERT INTO photos (user_id, url, position) VALUES ($1, $2, $3)`, [userId, url, i]);
        }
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

  async touch(userId: string) {
    await this.db.query(`UPDATE users SET last_active = now() WHERE id = $1`, [userId]);
  }

  async getPublicProfile(viewerId: string, userId: string) {
    const profile = await this.db.one(
      `SELECT ${PUBLIC_PROFILE_COLUMNS},
              round((ST_Distance(u.location, me.location) / 1000)::numeric, 1)::float AS distance_km
       FROM users u, users me
       WHERE u.id = $2 AND me.id = $1
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = $1 AND b.to_id = $2) OR (b.from_id = $2 AND b.to_id = $1))`,
      [viewerId, userId],
    );
    if (!profile) throw new NotFoundException();
    return profile;
  }

  /** Danh sách thẻ cho màn hình Khám phá. */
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
       FROM users u, me
       WHERE u.id <> me.id
         AND u.name IS NOT NULL
         AND (me.show_gender IS NULL OR u.gender = ANY(me.show_gender))
         AND date_part('year', age(u.birthdate)) BETWEEN me.age_min AND me.age_max
         AND (me.location IS NULL OR u.location IS NULL OR ST_DWithin(u.location, me.location, me.max_km * 1000))
         AND NOT EXISTS (SELECT 1 FROM swipes s WHERE s.from_id = me.id AND s.to_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.from_id = me.id AND b.to_id = u.id)
                                                  OR (b.from_id = u.id AND b.to_id = me.id))
       ORDER BY u.last_active DESC, distance_km ASC NULLS LAST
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

  async block(userId: string, targetId: string) {
    await this.db.tx(async (c) => {
      await c.query(`INSERT INTO blocks (from_id, to_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, targetId]);
      await c.query(
        `UPDATE matches SET unmatched_at = now()
         WHERE user_a = LEAST($1::uuid, $2::uuid) AND user_b = GREATEST($1::uuid, $2::uuid) AND unmatched_at IS NULL`,
        [userId, targetId],
      );
    });
    return { ok: true };
  }

  async report(userId: string, targetId: string, reason: string) {
    await this.db.query(`INSERT INTO reports (from_id, to_id, reason) VALUES ($1, $2, $3)`, [userId, targetId, reason]);
    return { ok: true };
  }
}
