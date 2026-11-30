# mơ. — Dating app

```
Dating_App/
├── mobile/    Expo (React Native) + TypeScript + Expo Router
├── backend/   NestJS 12 + Socket.IO + PostgreSQL/PostGIS (pg)
└── docker-compose.yml   (tuỳ chọn: Postgres/Redis local)
```

## Chạy lần đầu

### 1. Database (Postgres cloud miễn phí, không cần Docker)

1. Tạo project trên **https://neon.tech** (hoặc Supabase), chọn region Singapore cho gần VN.
2. Copy connection string (dạng `postgresql://...?sslmode=require`).
3. Dán vào `backend/.env` ở dòng `DATABASE_URL=`.

### 2. Backend

```bash
cd backend
npm run db:migrate     # tạo bảng (+ bật PostGIS)
npm run db:seed        # dữ liệu mẫu (XOÁ dữ liệu cũ)
npm run start:dev      # http://localhost:3000/health
```

### 3. Mobile

```bash
cd mobile
npx expo start         # quét QR bằng app Expo Go trên điện thoại
```

Điện thoại và máy tính phải chung Wi-Fi. App tự lấy IP máy tính để gọi API cổng 3000;
nếu không được, tạo `mobile/.env` với `EXPO_PUBLIC_API_URL=http://<IP-máy-tính>:3000`.
Windows có thể cần cho phép Node.js qua Firewall.

Không dùng Expo Go: mở `http://<IP-máy-tính>:8081` bằng trình duyệt trên điện thoại (chung Wi-Fi, cả hai server đang chạy).
Trên web, các hộp thoại `Alert` không hiện (đăng xuất, thêm ảnh, menu ⋮, báo lỗi gửi tin).

**Tài khoản demo:** SĐT `0900000000`, OTP `123456` (ở môi trường dev mọi số đều nhận OTP `123456`, mã được in ra log backend).

Thử luồng match: tab **Lượt thích** → bấm ❤ trên Ngọc / Hà / Mai / An → tương hợp → mở chat.
Muốn thử chat realtime 2 phía: đăng nhập tài khoản thứ hai (vd `0900000007` = Vy) trên máy/trình duyệt khác.

## API

| Method | Path | Mô tả |
|---|---|---|
| POST | `/auth/otp/request` | `{ phone }` gửi OTP |
| POST | `/auth/otp/verify` | `{ phone, code }` → `{ accessToken, userId, needsOnboarding }` |
| GET / PATCH | `/users/me` | Hồ sơ của tôi (PATCH nhận thêm `hidden`, `acceptTerms: true`) |
| DELETE | `/users/me` | Xoá vĩnh viễn tài khoản + ảnh |
| POST | `/users/me/photos` | Upload ảnh (multipart, field `photo`, ≤ 8MB, tối đa 6) |
| DELETE | `/users/me/photos/:photoId` | Xoá ảnh |
| POST | `/users/me/photos/:photoId/primary` | Đặt ảnh đại diện |
| GET | `/users/me/blocks` | Danh sách đã chặn |
| PUT | `/users/me/preferences` | Bộ lọc khám phá |
| PUT / DELETE | `/users/me/location` | `{ lat, lng }` cập nhật / xoá vị trí |
| GET | `/users/:id` | Hồ sơ chi tiết (+ `compatibility`, `my_swipe`, `liked_me`, `match_id`) |
| GET | `/verification` | Trạng thái xác minh + tư thế gợi ý |
| POST | `/verification` | Gửi selfie (multipart: `selfie`, `pose`) |
| POST / DELETE | `/users/:id/block` | Chặn / bỏ chặn |
| POST | `/users/:id/report` | `{ reason }` báo cáo |
| GET | `/discover` | Thẻ Khám phá (kèm `% đồng điệu`, khoảng cách); hết người mới thì quay vòng người đã bỏ qua |
| POST | `/swipes` | `{ targetId, type: like\|pass\|super }` → `{ matched, matchId }`. Tối đa 100 lượt thích/siêu thích mỗi ngày (bỏ qua không tính), hết lượt → 403; quá 15 lượt/10 giây → 429 |
| GET | `/swipes/quota` | `{ limit, remaining, resetsInSec }` lượt thích còn lại, reset 00:00 giờ Việt Nam |
| GET | `/likes?sort=nearby\|recent` | Ai đã thích tôi |
| POST | `/likes/seen` | Đánh dấu đã xem |
| GET | `/matches` | Danh sách match + tin cuối + số chưa đọc |
| GET / POST | `/matches/:id/messages` | Lịch sử (30 tin mỗi trang, `?before=<id tin cũ nhất đang có>` để lấy trang cũ hơn) / gửi tin (REST fallback) |
| GET | `/matches/:id/presence` | `{ userId, online, last_active }` của người kia |
| POST | `/matches/:id/read` | Đánh dấu đã đọc |
| DELETE | `/matches/:id` | Huỷ tương hợp (vĩnh viễn, hai người không thể tương hợp lại) |
| GET | `/notifications` | 50 thông báo mới nhất (lượt thích, tương hợp, kết quả xác minh) |
| GET | `/notifications/unread` | `{ count }` số thông báo chưa đọc |
| POST | `/notifications/read` | Đánh dấu đã đọc tất cả |

Mọi route trừ `/auth/*` cần header `Authorization: Bearer <token>`.

### WebSocket (Socket.IO, cùng cổng 3000)

Kết nối với `auth: { token }`. Client gửi `message:send {matchId, content}` (có ack), `message:read {matchId}`, `typing {matchId}` (không có ack, mỗi kết nối tối đa 1 lần/giây).
Server đẩy `message:new`, `message:read`, `typing {matchId, userId}`, `match:new`, `like:new`, `match:removed`, `presence {userId, online, last_active}`, `verification:updated`.

## Duyệt xác minh selfie

Mở **http://localhost:3000/admin** (hoặc `http://<IP-máy>:3000/admin` trên điện thoại). Đăng nhập: user `admin`, mật khẩu là dòng `ADMIN_PASSWORD` trong `backend/.env` (để trống = tắt trang admin).
So khuôn mặt + tư thế trong selfie với ảnh hồ sơ → **Duyệt** (tích xanh) hoặc **Từ chối** kèm lý do. Selfie lưu ở `backend/private-uploads/` (không công khai) và bị xoá ngay sau khi duyệt.

## Việc tiếp theo (TODO trong code)

- Gửi SMS OTP thật (eSMS / SpeedSMS / Firebase Auth)
- Ảnh đang lưu ở `backend/uploads/` (dev) → khi deploy chuyển sang S3/Cloudflare R2 (`backend/src/users/photo-storage.ts`)
- Điều khoản & Chính sách (`mobile/src/constants/legal.ts`) là **bản nháp** — cần luật sư rà soát, điền email/pháp nhân thật
- Push notification (expo-notifications / FCM) khi có tin nhắn, match mới lúc offline
- Xác minh selfie tự động bằng AI so khuôn mặt (AWS Rekognition / Azure Face) thay cho duyệt tay; huỷ tích xanh khi đổi ảnh hồ sơ
- Redis: lưu OTP, presence, bộ đếm chống vuốt nhanh, Socket.IO adapter khi chạy nhiều instance
