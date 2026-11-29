-- Đang mở app (có kết nối socket). Chỉ tin khi last_active còn mới, phòng khi server tắt đột ngột
ALTER TABLE users ADD COLUMN IF NOT EXISTS connected BOOLEAN NOT NULL DEFAULT FALSE;

-- Số lượt thích đã dùng trong ngày (giờ Việt Nam). Mỗi người một dòng, sang ngày mới tự đếm lại từ đầu
CREATE TABLE daily_likes (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  day     DATE NOT NULL,
  used    INT  NOT NULL
);
