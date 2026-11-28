import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Thư mục lưu ảnh trên máy chủ (dev). Được phục vụ tĩnh tại /uploads. */
export const UPLOAD_DIR = join(process.cwd(), 'uploads');
export const UPLOAD_PREFIX = '/uploads/';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

export const ALLOWED_MIME = Object.keys(EXT);
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_PHOTOS = 6;

/**
 * Lưu ảnh xuống ổ đĩa, trả về đường dẫn tương đối (vd. /uploads/abc.jpg).
 * TODO: khi deploy, thay bằng S3 / Cloudflare R2 (presigned URL) — chỉ cần đổi 2 hàm này.
 */
export async function savePhoto(buffer: Buffer, mime: string): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${EXT[mime]}`;
  await writeFile(join(UPLOAD_DIR, name), buffer);
  return UPLOAD_PREFIX + name;
}

export async function removePhoto(url: string) {
  if (!url.startsWith(UPLOAD_PREFIX)) return; // ảnh ngoài (seed) thì bỏ qua
  const name = url.slice(UPLOAD_PREFIX.length);
  if (!/^[\w-]+\.[a-z]+$/.test(name)) return; // chặn path traversal
  await unlink(join(UPLOAD_DIR, name)).catch(() => {});
}

// ---------- File riêng tư (selfie xác minh) — KHÔNG phục vụ tĩnh ----------

export const PRIVATE_DIR = join(process.cwd(), 'private-uploads');

export async function savePrivate(buffer: Buffer, mime: string): Promise<string> {
  await mkdir(PRIVATE_DIR, { recursive: true });
  const name = `${randomUUID()}.${EXT[mime]}`;
  await writeFile(join(PRIVATE_DIR, name), buffer);
  return name;
}

/** Đường dẫn tuyệt đối tới file riêng tư, hoặc null nếu tên không hợp lệ. */
export function privatePath(name: string): string | null {
  return /^[\w-]+\.[a-z]+$/.test(name) ? join(PRIVATE_DIR, name) : null;
}

export async function removePrivate(name: string | null) {
  const p = name ? privatePath(name) : null;
  if (p) await unlink(p).catch(() => {});
}
