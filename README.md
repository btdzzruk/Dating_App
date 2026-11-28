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

**Tài khoản demo:** SĐT `0900000000`, OTP `123456` (ở môi trường dev mọi số đều nhận OTP `123456`, mã được in ra log backend).

Thử luồng match: tab **Lượt thích** → bấm ❤ trên Ngọc / Hà / Mai / An → tương hợp → mở chat.
Muốn thử chat realtime 2 phía: đăng nhập tài khoản thứ hai (vd `0900000007` = Vy) trên máy/trình duyệt khác.

## API

| Method | Path | Mô tả |
|---|---|---|
| POST | `/auth/otp/request` | `{ phone }` gửi OTP |
| POST | `/auth/otp/verify` | `{ phone, code }` → `{ accessToken, userId, needsOnboarding }` |
| GET / PATCH | `/users/me` | Hồ sơ của tôi |
| PUT | `/users/me/preferences` | Bộ lọc khám phá |
| PUT | `/users/me/location` | `{ lat, lng }` |
| GET | `/users/:id` | Hồ sơ công khai |
| POST | `/users/:id/block`, `/users/:id/report` | Chặn / báo cáo |
| GET | `/discover` | Thẻ Khám phá (kèm `% đồng điệu`, khoảng cách) |
| POST | `/swipes` | `{ targetId, type: like\|pass\|super }` → `{ matched, matchId }` |
| GET | `/likes?sort=nearby\|recent` | Ai đã thích tôi |
| POST | `/likes/seen` | Đánh dấu đã xem |
| GET | `/matches` | Danh sách match + tin cuối + số chưa đọc |
| GET / POST | `/matches/:id/messages` | Lịch sử / gửi tin (REST fallback) |
| POST | `/matches/:id/read` | Đánh dấu đã đọc |
| DELETE | `/matches/:id` | Huỷ tương hợp |

Mọi route trừ `/auth/*` cần header `Authorization: Bearer <token>`.

### WebSocket (Socket.IO, cùng cổng 3000)

Kết nối với `auth: { token }`. Client gửi `message:send {matchId, content}` (có ack), `message:read {matchId}`.
Server đẩy `message:new`, `message:read`, `match:new`, `like:new`, `match:removed`.

## Việc tiếp theo (TODO trong code)

- Gửi SMS OTP thật (eSMS / SpeedSMS / Firebase Auth)
- Upload ảnh (expo-image-picker + S3/Cloudflare R2 presigned URL)
- Lấy vị trí GPS (expo-location → `PUT /users/me/location`)
- Push notification (expo-notifications / FCM) khi có tin nhắn, match mới lúc offline
- Màn bộ lọc, chỉnh sửa hồ sơ, xem chi tiết hồ sơ, menu báo cáo/chặn trong chat
- Vuốt thẻ bằng cử chỉ (react-native-gesture-handler + reanimated, đã cài sẵn)
- Redis: lưu OTP, presence, Socket.IO adapter khi chạy nhiều instance
