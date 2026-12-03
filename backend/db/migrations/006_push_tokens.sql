-- Mã push (Expo push token) của từng thiết bị. Một người có thể có nhiều thiết bị.
-- Mỗi mã chỉ thuộc một người: đăng xuất rồi đăng nhập tài khoản khác trên cùng máy thì mã chuyển sang người mới
CREATE TABLE push_tokens (
  token      TEXT PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform   VARCHAR(10) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user_idx ON push_tokens (user_id);
