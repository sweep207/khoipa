# Sweep / Uplocket — iOS App Hub

Website kho ứng dụng IPA, game và công cụ iOS; giao diện tĩnh chạy trên GitHub Pages hoặc Cloudflare Pages, quản trị bằng Cloudflare Worker + D1.

- Trang chủ: `index.html`
- Quản trị: `/admin/`
- API Worker: `worker/src/index.js`
- Schema D1: `worker/schema.sql`
- Hướng dẫn API: `worker/README.md`

## Website hosting
**Cloudflare Pages (khuyến nghị):** kết nối repository này, framework preset None, build command để trống, output directory `/` hoặc `.`.
**GitHub Pages:** Settings → Pages → Build and deployment → GitHub Actions. Workflow `.github/workflows/pages.yml` đã có sẵn.

## API
Làm theo `worker/README.md`. Sau khi deploy Worker, cấu hình URL Worker trong hằng `SWEEP_API` ở script cuối `index.html` hoặc lưu key `sweep_api_public` trong localStorage để thử trên thiết bị hiện tại. Admin nhập URL Worker ở màn hình đăng nhập.

## Lưu trữ file
Upload trong Admin gửi file đến GitHub Releases. Repo chứa Releases phải **public** để khách tải file không cần đăng nhập. Repository `sweep207/khoipa` hiện đang private; không nên đổi public nếu trong đó có mã nguồn hoặc dữ liệu riêng tư. Hãy tạo/chọn một repository public riêng làm kho Releases rồi chỉnh `GITHUB_REPO` trong Worker. File lớn có thể dùng link ngoài.
