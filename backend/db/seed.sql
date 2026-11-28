-- Dữ liệu mẫu cho môi trường dev. Chạy: npm run db:seed (từ thư mục backend)
-- Tài khoản demo: SĐT 0900000000, mã OTP dev: 123456
BEGIN;

TRUNCATE users, interests RESTART IDENTITY CASCADE;

INSERT INTO interests (name) VALUES
  ('Cà phê'), ('Du lịch'), ('Âm nhạc'), ('Đọc sách'), ('Nấu ăn'),
  ('Thể thao'), ('Phim ảnh'), ('Nhiếp ảnh'), ('Yoga'), ('Thú cưng');

-- Toạ độ quanh trung tâm TP.HCM (10.7769, 106.7009)
INSERT INTO users (id, phone, name, birthdate, gender, bio, job, city, intent, location, verified) VALUES
  ('00000000-0000-4000-8000-000000000001', '0900000000', 'Minh', '1998-03-12', 'male',   'Thích cà phê sáng và những chuyến đi xa.', 'Developer', 'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.7009 10.7769)'), TRUE),
  ('00000000-0000-4000-8000-000000000002', '0900000002', 'Linh',  '2001-05-20', 'female', 'Một chút tình cờ, một người đặc biệt.',   'Designer',  'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.7150 10.7860)'), TRUE),
  ('00000000-0000-4000-8000-000000000003', '0900000003', 'Ngọc',  '2001-08-02', 'female', 'Yêu hoa và nắng.',                         'Marketing', 'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.7250 10.7900)'), FALSE),
  ('00000000-0000-4000-8000-000000000004', '0900000004', 'Hà',    '2000-01-15', 'female', 'Biển là nhà.',                             'Kế toán',   'Hồ Chí Minh', 'casual',  ST_GeogFromText('POINT(106.6600 10.7600)'), TRUE),
  ('00000000-0000-4000-8000-000000000005', '0900000005', 'Mai',   '2001-11-30', 'female', 'Mọt sách chính hiệu.',                     'Giáo viên', 'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.7050 10.7800)'), FALSE),
  ('00000000-0000-4000-8000-000000000006', '0900000006', 'An',    '1999-07-07', 'female', 'Cười nhiều, lo ít.',                       'Nhiếp ảnh', 'Hồ Chí Minh', 'unsure',  ST_GeogFromText('POINT(106.6800 10.8000)'), FALSE),
  ('00000000-0000-4000-8000-000000000007', '0900000007', 'Vy',    '2000-04-04', 'female', 'Cuối tuần đi cà phê nhé?',                 'Sinh viên', 'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.6950 10.7700)'), TRUE),
  ('00000000-0000-4000-8000-000000000008', '0900000008', 'Chi',   '2001-09-09', 'female', 'Nghe nhạc cả ngày.',                       'Ca sĩ',     'Hồ Chí Minh', 'casual',  ST_GeogFromText('POINT(106.7100 10.7650)'), FALSE),
  ('00000000-0000-4000-8000-000000000009', '0900000009', 'Hương', '1998-12-12', 'female', 'Đà Lạt là chân ái.',                       'Bác sĩ',    'Hồ Chí Minh', 'serious', ST_GeogFromText('POINT(106.6900 10.7850)'), TRUE),
  ('00000000-0000-4000-8000-000000000010', '0900000010', 'Trang', '2000-02-28', 'female', 'Chúc bạn một ngày thật vui!',              'HR',        'Hồ Chí Minh', 'friends', ST_GeogFromText('POINT(106.7200 10.7750)'), FALSE);

-- Ảnh mẫu (randomuser.me portraits, chỉ dùng cho dev)
INSERT INTO photos (user_id, url, position)
SELECT u.id, 'https://randomuser.me/api/portraits/' ||
       CASE WHEN u.gender = 'male' THEN 'men' ELSE 'women' END || '/' || (row_number() OVER (ORDER BY u.id) + 20) || '.jpg', 0
FROM users u;

INSERT INTO preferences (user_id, age_min, age_max, max_distance_km)
SELECT id, 18, 40, 30 FROM users;

-- Sở thích
INSERT INTO user_interests (user_id, interest_id)
SELECT u.id, i.id FROM users u JOIN interests i ON
  (u.name = 'Minh'  AND i.name IN ('Cà phê', 'Du lịch', 'Âm nhạc')) OR
  (u.name = 'Linh'  AND i.name IN ('Cà phê', 'Du lịch', 'Nhiếp ảnh')) OR
  (u.name = 'Ngọc'  AND i.name IN ('Du lịch', 'Yoga')) OR
  (u.name = 'Hà'    AND i.name IN ('Du lịch', 'Thể thao')) OR
  (u.name = 'Mai'   AND i.name IN ('Đọc sách', 'Cà phê')) OR
  (u.name = 'An'    AND i.name IN ('Nhiếp ảnh', 'Phim ảnh')) OR
  (u.name = 'Vy'    AND i.name IN ('Cà phê', 'Âm nhạc')) OR
  (u.name = 'Chi'   AND i.name IN ('Âm nhạc')) OR
  (u.name = 'Hương' AND i.name IN ('Du lịch', 'Nấu ăn')) OR
  (u.name = 'Trang' AND i.name IN ('Thú cưng', 'Cà phê'));

-- Ngọc, Hà, Mai, An đã thích Minh → hiện ở tab "Lượt thích"
INSERT INTO swipes (from_id, to_id, type, seen) VALUES
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', 'like', FALSE),
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000001', 'like', TRUE),
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000001', 'super', FALSE),
  ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001', 'like', TRUE);

-- Vy, Chi, Hương, Trang đã match với Minh (like hai chiều)
INSERT INTO swipes (from_id, to_id, type, seen)
SELECT a, b, 'like', TRUE FROM (VALUES
  ('00000000-0000-4000-8000-000000000001'::uuid, '00000000-0000-4000-8000-000000000007'::uuid),
  ('00000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008'),
  ('00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000009'),
  ('00000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000010'),
  ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001')
) AS t(a, b);

INSERT INTO matches (id, user_a, user_b, created_at) VALUES
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000007', now() - interval '1 day'),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', now() - interval '1 day'),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000009', now() - interval '2 days'),
  ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000010', now() - interval '2 days');

INSERT INTO messages (match_id, sender_id, content, created_at, read_at) VALUES
  ('10000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000007', 'Cuối tuần mình đi cà phê nhé?', now() - interval '2 minutes', NULL),
  ('10000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000008', 'Bạn hay nghe nhạc gì thế?', now() - interval '15 minutes', NULL),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000009', 'Bạn từng đi Đà Lạt chưa?', now() - interval '1 day', now()),
  ('10000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000001', 'Mình cũng thích Đà Lạt lắm.', now() - interval '1 day' + interval '1 minute', now()),
  ('10000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000010', 'Chúc bạn một ngày thật vui!', now() - interval '1 day', now());

COMMIT;
