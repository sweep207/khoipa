# Sweep / Uplocket API

Cloudflare Worker + D1. GitHub Releases lưu file upload; JSON Feed và GitHub Releases là nguồn đồng bộ. Không dùng R2.

## Thiết lập
1. Cài Node.js và Wrangler: `npm i -g wrangler`, đăng nhập `wrangler login`.
2. Tạo database: `cd worker && wrangler d1 create sweep-uplocket`.
3. Điền `database_id` trả về vào `wrangler.toml`.
4. Chạy schema: `wrangler d1 execute sweep-uplocket --remote --file=./schema.sql`.
5. Tạo GitHub Fine-grained PAT cho repo `sweep207/khoipa`: Contents Read/Write, Metadata Read-only.
6. Đặt secrets: `wrangler secret put ADMIN_PASSWORD`, `wrangler secret put TOKEN_SECRET` (chuỗi ngẫu nhiên >=32 ký tự), `wrangler secret put GITHUB_TOKEN`.
7. Deploy: `wrangler deploy`.
8. Kiểm tra `https://TEN-WORKER.workers.dev/health`.
9. Mở `/admin/`, nhập URL Worker và mật khẩu.

## API
- `GET /api/public/apps`
- Admin: `POST /api/admin/login`, `GET/POST /api/admin/apps`, `DELETE /api/admin/apps/:id`, `GET/POST /api/admin/sources`, `DELETE /api/admin/sources/:id`, `POST /api/admin/upload`, `POST /api/admin/sync`, `GET /api/admin/logs`.
- Cron: tự đồng bộ mỗi 6 giờ.

## Nguồn
GitHub Releases: nhập URL repository công khai. Worker nhập assets có đuôi ipa, deb, zip, tipa, mobileconfig, dylib. JSON Feed: HTTPS trả về mảng hoặc object `{apps:[...]}`, mỗi app cần `name` và `url`.

## Giới hạn
Worker đặt giới hạn upload mặc định 90 MB, tùy giới hạn request của Cloudflare plan. Repo lưu Releases phải public để khách tải không cần đăng nhập; nếu repo này giữ private, hãy dùng repo public riêng cho Releases hoặc URL ngoài. Chỉ phân phối tệp bạn có quyền.
