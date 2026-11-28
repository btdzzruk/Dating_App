-- Yêu cầu xác minh bằng selfie (duyệt thủ công)
CREATE TYPE verification_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE verifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pose          TEXT NOT NULL,
  selfie_file   TEXT,                 -- tên file trong private-uploads/, xoá sau khi duyệt
  status        verification_status NOT NULL DEFAULT 'pending',
  reject_reason TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at   TIMESTAMPTZ
);
CREATE INDEX verifications_user_idx ON verifications (user_id, created_at DESC);
-- Mỗi người chỉ có tối đa 1 yêu cầu đang chờ
CREATE UNIQUE INDEX verifications_one_pending ON verifications (user_id) WHERE status = 'pending';
