# Kho IPA — Telegram history importer

Dịch vụ Node.js riêng dùng Telegram MTProto để quét lịch sử **kênh công khai** mà tài khoản Telegram đã đăng nhập có thể xem, tải IPA/DEB/ZIP/TIPA/MobileConfig/DYLIB và đưa file lên GitHub Releases. Metadata được ghi vào Kho IPA Worker/D1.

## Vì sao chạy riêng?

Cloudflare Worker không phù hợp để chạy MTProto/TCP. Importer chạy bằng Node.js; Worker hiện tại tiếp tục phục vụ website và D1. Không cần bot làm quản trị viên kênh công khai. Tài khoản Telegram phải truy cập được kênh.

## Cấu hình

1. Cài Node.js 20+.
2. Tạo Telegram API credentials tại https://my.telegram.org.
3. Sao chép `.env.example` thành `.env`, điền `TG_API_ID`, `TG_API_HASH`, `ADMIN_API_URL`, `ADMIN_PASSWORD`, `GITHUB_TOKEN` (repo scope chỉ cần quyền Contents/R/W hoặc quyền tương đương để quản lý Releases), và một `IMPORTER_API_KEY` ngẫu nhiên dài.
4. Cài dependencies: `npm install`.
5. Tạo session trên máy cá nhân: `npm run auth`. Mã xác minh Telegram chỉ nhập trực tiếp trong terminal của máy bạn. Đưa chuỗi session in ra vào biến `TG_SESSION` trên máy chạy importer. **Không gửi mã OTP, mật khẩu 2FA hoặc session cho người khác.**
6. Chạy `npm start`.

## Quét lịch sử kênh công khai

Gọi `POST /scan` với header `Authorization: Bearer <IMPORTER_API_KEY>` và JSON:

```json
{ "channel": "iosvn" }
```

Có thể truyền username hoặc URL công khai. Importer quét từ bài mới về bài cũ, chỉ lấy file có đuôi được hỗ trợ, tạo ID ổn định theo channel/message để tránh nhập trùng. `GET /health` xem tiến độ/lượt quét gần nhất.

## Giới hạn và an toàn

- Tài khoản Telegram phải có quyền xem nội dung. Không vượt quyền riêng tư hoặc hạn chế tải của kênh.
- Dùng đúng các file bạn có quyền lưu trữ/phân phối lại.
- File được tải vào RAM trước khi gửi lên GitHub Releases; đặt `MAX_FILE_MB` phù hợp với RAM của máy chủ. GitHub có giới hạn dung lượng và chính sách Releases; cần thử với file lớn thực tế.
- Không bật endpoint ra Internet nếu chưa đặt `IMPORTER_API_KEY` mạnh và HTTPS. Giữ `.env`/TG_SESSION bí mật.
- Đây là lượt quét lịch sử theo yêu cầu; chưa tự chạy nền định kỳ. Có thể bổ sung đồng bộ bài mới sau khi kiểm thử kết nối và quyền truy cập.
