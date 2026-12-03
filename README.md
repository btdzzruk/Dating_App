# mơ. — Dating app

```
Dating_App/
├── mobile/    Expo (React Native) + TypeScript + Expo Router
├── backend/   NestJS 12 + Socket.IO + PostgreSQL/PostGIS (pg)
├── share/     Chia sẻ app ra Internet bằng link tạm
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

Nếu đã đặt `TEST_LOGINS` trong `backend/.env` thì chỉ các số trong đó đăng nhập được, bằng mã riêng (OTP `123456` bị tắt ở mọi nơi, kể cả Expo Go). Muốn dùng lại OTP chung khi dev thì xoá dòng đó, khởi động lại backend và không mở link chia sẻ.

**Tài khoản demo:** SĐT `0900000000`, OTP `123456` (ở môi trường dev mọi số đều nhận OTP `123456`, mã được in ra log backend).

Thử luồng match: tab **Lượt thích** → bấm ❤ trên Ngọc / Hà / Mai / An → tương hợp → mở chat.
Muốn thử chat realtime 2 phía: đăng nhập tài khoản thứ hai (vd `0900000007` = Vy) trên máy/trình duyệt khác.

## Chia sẻ từ xa (không cần Expo Go, không cần chung Wi-Fi)

Chuẩn bị một lần:

1. Trong `backend/.env`, đặt `TEST_LOGINS=số:mã,số:mã` (mã 6 số, mỗi số một mã khác nhau). Nhập sai 5 lần thì số đó bị khoá 15 phút.
2. Tải `cloudflared-windows-amd64.exe` từ https://github.com/cloudflare/cloudflared/releases, so mã SHA-256 với trang đó, rồi lưu thành `share/bin/cloudflared.exe`.

Mỗi lần chạy (hai cửa sổ terminal, giữ cả hai mở):

```bash
cd backend && npm run build && npm run start:prod
```

```bash
cd mobile && npx expo export --platform web   # chỉ cần chạy lại khi sửa code mobile
cd .. && node share/start.mjs                 # in ra link https://....trycloudflare.com
```

- Link đổi sau mỗi lần chạy và chỉ hoạt động khi máy tính bật. Đây là link để thử, Cloudflare không cam kết luôn chạy. Gặp lỗi 429 thì chờ một lúc rồi thử lại.
- Link đi qua `share/start.mjs`, chỉ cho qua các đường dẫn app cần. Không mở được `/admin` qua link.
- Không tạo link thẳng tới cổng 3000, vì như vậy sẽ đưa cả `/admin` ra Internet.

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
| PUT / DELETE | `/users/me/push-token` | `{ token, platform: ios\|android }` đăng ký mã push của máy / `{ token }` gỡ khi đăng xuất |
| GET | `/notifications` | 50 thông báo mới nhất (lượt thích, tương hợp, kết quả xác minh) |
| GET | `/notifications/unread` | `{ count }` số thông báo chưa đọc |
| POST | `/notifications/read` | Đánh dấu đã đọc tất cả |

Mọi route trừ `/auth/*` cần header `Authorization: Bearer <token>`. Tài khoản bị khoá nhận 401 kèm `code: "ACCOUNT_LOCKED"`, và 403 khi đăng nhập.

### WebSocket (Socket.IO, cùng cổng 3000)

Kết nối với `auth: { token }`. Client gửi `message:send {matchId, content}` (có ack), `message:read {matchId}`, `typing {matchId}` (không có ack, mỗi kết nối tối đa 1 lần/giây).
Server đẩy `message:new`, `message:read`, `typing {matchId, userId}`, `match:new`, `like:new`, `match:removed`, `presence {userId, online, last_active}`, `verification:updated`, `account:locked {message}` (sau đó server ngắt kết nối).

## Thông báo đẩy (push)

Khi người nhận **không mở app** (đóng hẳn hoặc chạy nền), server gửi push qua Expo Push Service (miễn phí):

- Tin nhắn mới: tên người gửi + 100 ký tự đầu. Bấm vào để mở cuộc trò chuyện.
- Tương hợp mới: chỉ báo cho người kia, vì người vừa vuốt đã thấy kết quả trên màn hình. Bấm vào để mở chat.
- Lượt thích / siêu thích mới: không nêu tên. Bấm vào để mở tab Lượt thích.
- Kết quả xác minh selfie. Bấm vào để mở màn xác minh.

Đang mở app thì không có push, vì màn hình đã cập nhật qua socket. Đăng xuất thì máy đó thôi nhận thông báo của tài khoản.

**Không chạy trong Expo Go trên Android và không chạy trên web.** App vẫn chạy bình thường ở đó, chỉ không có push. Muốn thử push:

1. `cd mobile && npx eas-cli@latest init`: tạo project trên expo.dev (cần tài khoản Expo miễn phí) và ghi `extra.eas.projectId` vào `app.json`.
2. Android: tạo project Firebase, rồi tải khoá FCM V1 lên bằng `npx eas-cli@latest credentials`. Xem https://docs.expo.dev/push-notifications/fcm-credentials/
3. iOS: cần tài khoản Apple Developer trả phí. `eas build` sẽ tự tạo khoá push.
4. `npx eas-cli@latest build --profile development --platform android`, cài bản build lên máy, đăng nhập và cho phép thông báo.
5. Thoát app trên máy đó rồi nhắn tin cho tài khoản này từ máy khác.

## Trang quản trị

Mở **http://localhost:3000/admin** (hoặc `http://<IP-máy>:3000/admin` trên điện thoại). Đăng nhập: user `admin`, mật khẩu là dòng `ADMIN_PASSWORD` trong `backend/.env` (để trống = tắt trang admin).

### Tổng quan

Các ô số liệu: người dùng, online, đăng ký mới, đã xác minh, tương hợp, tin nhắn, lượt thích hôm nay, báo cáo và selfie đang chờ. Bên dưới là biểu đồ đăng ký 14 ngày (giờ Việt Nam). Bấm vào một ô để mở danh sách tương ứng.

### Người dùng

Tìm theo tên hoặc số điện thoại. Lọc theo: đang online, đã/chưa xác minh, đang bị báo cáo, bị khoá, đang ẩn, chưa tạo xong hồ sơ. Sắp xếp theo mới đăng ký, hoạt động gần đây, bị báo cáo nhiều hoặc tên. Mỗi trang 30 người, bấm **Tải thêm** để xem tiếp.

Với từng người: số tương hợp, lượt được thích, số tin đã gửi (không xem được nội dung). Admin có thể **khoá / mở khoá** trực tiếp, không cần chờ ai báo cáo. Bấm **Chi tiết** để xem bio, ảnh, và **xoá ảnh vi phạm**.

### Duyệt xác minh selfie

So khuôn mặt + tư thế trong selfie với ảnh hồ sơ → **Duyệt** (tích xanh) hoặc **Từ chối** kèm lý do. Selfie lưu ở `backend/private-uploads/` (không công khai) và bị xoá ngay sau khi duyệt.

### Xử lý báo cáo

- Tab **Báo cáo**: gộp theo người bị báo cáo, ai bị nhiều người báo cáo nhất thì lên đầu. Chọn **Bỏ qua báo cáo**, hoặc chọn lý do rồi **Khoá tài khoản**. Trang này không hiện nội dung tin nhắn.
- Khoá có hiệu lực ngay: người đó bị đăng xuất trên mọi thiết bị, thấy lý do (không biết ai báo cáo) và không đăng nhập lại hay tự xoá tài khoản được. Hồ sơ, lượt thích và cuộc trò chuyện của họ bị ẩn với người khác.
- Tab **Đã khoá** → **Mở khoá**: không có gì bị xoá nên tương hợp và tin nhắn trở lại như cũ.
- Danh sách khoá được giữ trong RAM. Sau `db:seed` hoặc sửa thẳng trong database thì phải khởi động lại backend.

## Việc tiếp theo (TODO trong code)

- Gửi SMS OTP thật (eSMS / SpeedSMS / Firebase Auth)
- Ảnh đang lưu ở `backend/uploads/` (dev) → khi deploy chuyển sang S3/Cloudflare R2 (`backend/src/users/photo-storage.ts`)
- Điều khoản & Chính sách (`mobile/src/constants/legal.ts`) là **bản nháp** — cần luật sư rà soát, điền email/pháp nhân thật
- Push: đọc receipt của Expo (sau khoảng 15 phút) để bỏ mã chết mà ticket chưa báo. Thêm cài đặt tắt từng loại thông báo
- Xác minh selfie tự động bằng AI so khuôn mặt (AWS Rekognition / Azure Face) thay cho duyệt tay; huỷ tích xanh khi đổi ảnh hồ sơ
- Redis: lưu OTP, danh sách tài khoản bị khoá, presence, bộ đếm chống vuốt nhanh, Socket.IO adapter khi chạy nhiều instance
