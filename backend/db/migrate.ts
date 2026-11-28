/**
 * Chạy migration (và seed nếu có cờ --seed) tới DATABASE_URL trong .env.
 * Không cần Docker hay psql — dùng được với Neon, Supabase hoặc Postgres cài trên máy.
 *
 *   npm run db:migrate         # chạy các file db/migrations/*.sql chưa chạy
 *   npm run db:seed            # nạp dữ liệu mẫu (xoá dữ liệu cũ!)
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

process.loadEnvFile?.(join(import.meta.dirname, '..', '.env'));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Thiếu DATABASE_URL trong backend/.env');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });

try {
  await client.connect();
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);

  const dir = join(import.meta.dirname, 'migrations');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const done = new Set((await client.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

  for (const file of files) {
    if (done.has(file)) continue;
    console.log(`→ migrate ${file}`);
    await client.query('BEGIN');
    try {
      await client.query(await readFile(join(dir, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  }
  console.log('✓ Migration xong');

  if (process.argv.includes('--seed')) {
    console.log('→ seed db/seed.sql');
    await client.query(await readFile(join(import.meta.dirname, 'seed.sql'), 'utf8'));
    console.log('✓ Seed xong — đăng nhập bằng SĐT 0900000000, OTP 123456');
  }
} catch (err) {
  console.error('✗ Lỗi:', (err as Error).message);
  process.exitCode = 1;
} finally {
  await client.end();
}
