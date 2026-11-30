-- Khoá tài khoản: chỉ ẩn chứ không xoá gì, nên mở khoá là mọi thứ (tương hợp, tin nhắn) trở lại như cũ
ALTER TABLE users ADD COLUMN locked_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN lock_reason TEXT;

-- Trạng thái xử lý báo cáo: đang chờ / bỏ qua (không vi phạm) / đã khoá người bị báo cáo
CREATE TYPE report_status AS ENUM ('open', 'dismissed', 'actioned');
ALTER TABLE reports ADD COLUMN status report_status NOT NULL DEFAULT 'open';
ALTER TABLE reports ADD COLUMN reviewed_at TIMESTAMPTZ;
CREATE INDEX reports_to_idx ON reports (to_id, status);
