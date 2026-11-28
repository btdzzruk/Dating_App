-- Điều khoản, ẩn hồ sơ
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE;
-- Người dùng mẫu coi như đã đồng ý điều khoản
UPDATE users SET terms_accepted_at = created_at WHERE name IS NOT NULL AND terms_accepted_at IS NULL;
