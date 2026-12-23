# 🎄 Cây thông Noel 3D — món quà Giáng Sinh

Website cây thông Noel 3D giữa một ngôi làng châu Âu trên cao nguyên tuyết: cây nhiều tầng, đèn ấm nhấp nháy, ngày/đêm, ông già Noel cưỡi xe tuần lộc, người tuyết, ảnh với 6 kiểu khung và 6 kiểu trưng bày, điều khiển bằng cử chỉ tay.
Chạy mượt trên điện thoại, triển khai lên VPS bằng Docker kèm HTTPS tự động.

## Tính năng

| Nhóm | Chi tiết |
|---|---|
| Cây | Cây hạt kiểu "tung ⇄ ghép": 7k–16k hạt xanh ngọc lục bảo rải đều theo diện tích mặt nón (không chói ở ngọn/lõi), ánh kim tuyến lấp lánh; 140–260 đèn 4 màu nhấp nháy dịu; hộp quà, quả châu, kẹo gậy xoay chậm; hạt lấp lánh bạc bay quanh; 3 dải ruy băng vàng xoắn quanh cây có đốm sáng chạy và kim tuyến (sáng cả ngày lẫn đêm), sóng sáng quét từ gốc lên ngọn mỗi 7 giây, quầng sáng phía sau cây ban đêm; sao vàng 3D có hào quang. Cây mọc từ gốc lên, nút **Tung / Ghép** |
| Ngày / đêm | Nút ☀️/🌙 chuyển mượt trong 2 giây. Ngày: trời xanh nhạt, nắng, tắt mọi đèn và bloom. Đêm: trời xanh thẫm, trăng, sao, cực quang nhẹ, đèn cây và cửa sổ sáng ấm |
| Bối cảnh | Cao nguyên tuyết gồ ghề, 3 lớp núi tuyết/băng 360°, sương mù tạo chiều sâu, hồ băng phản chiếu, rừng thông nhỏ, cột băng, tuyết rơi |
| Làng | 6 ngôi nhà mô hình 3D (glTF, CC0) đặt vòng xa ~24 m để cây thông là tâm điểm; mái tự phủ tuyết theo hướng bề mặt, đèn lồng trước cửa, cửa sổ sáng ban đêm. Thiếu file model thì tự dùng nhà dựng thủ tục |
| Bầu trời | Đêm: đèn trời (đèn lồng giấy) bay lên lấp lánh, trôi theo gió. Ngày: khinh khí cầu nhiều màu bay vòng xa, lửa đốt nhấp nháy |
| Ông già Noel | Xe trượt + túi quà + 6 tuần lộc chạy chân, nhấp nhô lệch nhịp; bay quỹ đạo số 8 quanh cây và làng, đổi độ cao, nghiêng khi vào cua, có vệt tuyết lấp lánh. Ban đêm: dây bóng đèn nhiều màu quanh xe, càng trượt phát sáng, đèn lồng chiếu sáng tuần lộc, mũi đỏ tuần lộc dẫn đầu. Nút 🎁 để thả quà xuống |
| Người tuyết | 4 người tuyết khác nhau (khăn, mũ, mũi cà rốt), thỉnh thoảng vẫy tay; bấm vào thì nhảy lên |
| Ảnh | Upload nhiều ảnh (JPEG/PNG/WebP/**HEIC**), nén trên máy. Nút 📸: 6 kiểu khung dạng mô hình 3D (polaroid, khung gỗ vát cạnh, khung vàng baroque oval, quả cầu tuyết thuỷ tinh, hộp quà có nơ, quả châu treo — hoặc trộn lẫn) × 6 kiểu trưng bày (treo trên cây, băng chuyền, xoắn ốc, lật album, trái tim, trình chiếu toàn màn hình). Bấm ảnh để phóng to mượt, vuốt / phím ← → để đổi ảnh |
| Mở đầu | Màn hình tải có thanh tiến độ, rồi màn "Gửi [tên]" có nút **Mở quà**: phát nhạc, cây mọc lên, pháo hoa, hiện lời chúc |
| Cử chỉ | Bật webcam khi muốn (xem bảng dưới). Không có camera thì mọi thứ vẫn dùng được bằng chuột / chạm |
| Hiệu năng | Tự nhận diện máy (3 mức Cao/Vừa/Nhẹ); FPS thấp thì tự giảm tiếp. Ép mức bằng `?q=low` / `?q=medium` / `?q=high` (thêm `&lock=1` để không tự giảm) |

### Cử chỉ tay

Giữ yên ~0,3 giây để kích hoạt; mỗi cử chỉ có thời gian chờ để không bắn lặp; toạ độ tay được làm mượt.

| Cử chỉ | Tác dụng |
|---|---|
| 🤏 Chụm ngón cái + trỏ | Mở ảnh đang chọn |
| 👈 👉 Vuốt trái / phải | Đổi ảnh (cả khi đang phóng to) |
| 👆 👇 Vuốt lên / xuống | Ban ngày / ban đêm |
| 🖐️ Xoè tay + di chuyển chậm | Xoay cảnh |
| 🙌 Hai tay ra xa / lại gần | Phóng to / thu nhỏ |
| ✌️ Chữ V | Đổi kiểu khung ảnh |
| ✊ Nắm tay | Ghép cây + đưa ảnh về cây + đóng ảnh |
| 👍 Ngón cái | Ông già Noel thả quà + pháo hoa |
| ☝️ Chỉ lên | Tung cây |

So với bản đầu: xoè tay giờ là **xoay** (tung chuyển sang ☝️), chữ V giờ là **đổi khung** (pháo hoa chuyển sang 👍).

Nhận diện chạy ở 640×480, ~20 lần/giây, trong **Web Worker** (ưu tiên GPU; nếu GPU trong worker bị treo thì tự chuyển CPU; trình duyệt không hỗ trợ worker thì chạy ở luồng chính).

Có hai vai trò:
- **Mã xem** (`VIEW_CODE`): người nhận chỉ xem.
- **Mã quản trị** (`ADMIN_CODE`): thêm, sửa, xoá ảnh bằng nút 🖼️.

---

## Triển khai lên VPS

Yêu cầu: VPS Linux đã cài Docker Engine và Compose v2, cổng 80/443 đang trống, tên miền đã trỏ bản ghi A/AAAA về IP của VPS.

```bash
git clone <repo> xmas && cd xmas

# 1. Tải tài nguyên bên thứ ba (có kiểm tra SHA-256)
sh scripts/fetch-assets.sh

# 2. (tuỳ chọn) nhạc nền: public/audio/music.mp3

# 3. Cấu hình
cp .env.example .env && chmod 600 .env
nano .env        # DOMAIN, VIEW_CODE, ADMIN_CODE, SESSION_SECRET, RECIPIENT_NAME, WISH_MESSAGE...
#   tạo khoá: openssl rand -base64 48

# 4. Chạy
docker compose up -d --build
docker compose ps          # app: healthy, caddy: Up
docker compose logs -f caddy   # xem quá trình xin chứng chỉ HTTPS
```

Mở `https://DOMAIN`, nhập **mã quản trị** để treo ảnh, rồi gửi link kèm **mã xem** cho người ấy.

### Vận hành

```bash
docker compose logs -f app                      # log ứng dụng
docker compose up -d --build                    # cập nhật sau khi sửa mã/.env
docker compose down                             # dừng (ảnh vẫn còn trong volume)

# Sao lưu / khôi phục ảnh
docker run --rm -v xmas_photos:/data -v "$PWD":/b alpine tar czf /b/photos-backup.tgz -C /data .
docker run --rm -v xmas_photos:/data -v "$PWD":/b alpine sh -c 'tar xzf /b/photos-backup.tgz -C /data && chown -R 1000:1000 /data'
```

- **Đổi mã:** sửa `.env` rồi chạy `docker compose up -d`. Mọi phiên đăng nhập cũ của vai trò đó mất hiệu lực ngay.
- **Trùng dải IP mạng nội bộ:** đặt `APP_SUBNET` / `APP_IP` trong `.env`.

---

## Phát triển cục bộ

Cần Node ≥ 22.

```bash
npm ci --ignore-scripts
sh scripts/fetch-assets.sh
cp .env.example .env   # thêm COOKIE_SECURE=false và TRUST_PROXY=0 khi chạy http://localhost
npm run build && npm run dev:server   # http://localhost:3000  (bản build + API)
npm run dev                           # http://localhost:5173  (Vite HMR, proxy /api -> :3000)
npm run test:server                   # 10 bài kiểm thử bảo mật/API
npm run test:gesture                  # 8 bài kiểm thử diễn giải cử chỉ (giữ 0,3 s, cooldown, vuốt, xoay, zoom)
```

### Cấu trúc

```
server/            Express: xác thực, giới hạn thử, xử lý ảnh (sharp + libheif), lưu trữ
src/scene/         Cảnh 3D (R3F): Tree, Star, Sky, DayNight, Terrain, Village, Santa, Snowmen,
                   Photos, Snow, Fireworks, Experience; geom.ts gộp khối thành 1 draw call
src/gesture/       interpret.ts (logic cử chỉ, có test), worker.ts (MediaPipe trong Web Worker), gestures.ts
src/ui/            Đăng nhập, Tải, Mở quà/Lời chúc, Lightbox ảnh, Trình chiếu, Bảng khung ảnh, Quản lý ảnh, Cử chỉ
tests/             Kiểm thử cử chỉ
scripts/           fetch-assets.sh (có checksum), copy-mediapipe.mjs
```

---

## Bảo mật

### Ứng dụng
- **Mã xem / mã quản trị** đặt trong `.env`. Ứng dụng từ chối khởi động nếu mã quá ngắn, hai mã trùng nhau hoặc `SESSION_SECRET` < 32 ký tự. So sánh mã bằng thời gian hằng.
- **Phiên** là token ký HMAC-SHA256 trong cookie `__Host-` có `HttpOnly`, `Secure`, `SameSite=Strict`. Phiên xem sống 30 ngày, phiên quản trị 12 giờ.
- **Giới hạn thử:** sai 5 lần/IP thì khoá 15 phút; ngoài ra có trần toàn cục 60 lần sai/giờ để chống dò mã từ nhiều IP. Mỗi lần sai bị trễ thêm. IP lấy theo đúng 1 lớp proxy (Caddy), nên client không giả được `X-Forwarded-For`.
- **Chống CSRF:** cookie `SameSite=Strict`, kèm header bắt buộc `X-Requested-With` và kiểm tra `Origin`.
- **Upload:**
  - nhận diện định dạng bằng magic bytes (không tin tên file hay Content-Type); chỉ nhận JPEG/PNG/WebP/HEIC
  - giới hạn 20 MB và 50 MP (chống bom giải nén), không nhận ảnh động
  - **mã hoá lại toàn bộ** sang JPEG, xoay theo EXIF rồi **xoá EXIF/GPS/XMP/ICC**; trình duyệt cũng nén và bỏ EXIF trước khi gửi
  - tên file là 128 bit ngẫu nhiên, ID được kiểm tra bằng regex nên không có path traversal
  - tối đa 2 ảnh được xử lý cùng lúc; lời nhắn bị cắt 300 ký tự và loại ký tự điều khiển
- **HEIC:** giải mã bằng libheif chạy trong WebAssembly (có sandbox). Đã thử với 124 file trong kho fuzzing của libheif: 4 file hợp lệ chuyển đổi đúng, 120 file hỏng/độc hại bị từ chối, không crash, RAM đỉnh khoảng 100 MB.
- **CSP chặt**, mọi tài nguyên (font, wasm/model MediaPipe, ảnh; bầu trời và ánh sáng môi trường dựng bằng shader nên không cần HDRI) đều từ chính domain:
  `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; …`
  - `'wasm-unsafe-eval'` bắt buộc cho WebAssembly của MediaPipe; không có `unsafe-eval` hay `unsafe-inline`.
- **Header khác:** HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` chỉ cho phép camera của chính site, `noindex`.
- **Webcam:** chỉ bật khi người xem bấm ✋, xử lý **hoàn toàn trên trình duyệt**, không có khung hình nào gửi đi. Khi đóng, mọi track camera đều được dừng.
  - Lưu ý: thư viện MediaPipe tự gửi *số liệu sử dụng* (không gửi hình ảnh) tới `odml.pa.googleapis.com` và không có tuỳ chọn tắt. CSP `connect-src 'self'` **chặn** request này.

### Docker
- Build nhiều tầng; image Node và Caddy **ghim cả phiên bản lẫn digest**.
- `npm ci --ignore-scripts` với lockfile; image chạy chỉ có 4 dependency runtime; **npm/npx/corepack đã bị gỡ** khỏi image.
- Chạy bằng user `node` (uid 1000) với `read_only`, `tmpfs /tmp` (noexec), `cap_drop: ALL`, `no-new-privileges`; có giới hạn RAM, CPU, số tiến trình và log.
- Không `privileged`, không mount `docker.sock` hay thư mục hệ thống; app chỉ có volume `/data`.
- Chỉ **Caddy** publish cổng 80/443 và tự xin chứng chỉ HTTPS. App nằm trong mạng `internal: true`: không ai từ ngoài vào được và app không ra được Internet. Caddy chỉ giữ `NET_BIND_SERVICE`.
- `.env`, ảnh và `data/` bị loại khỏi git (`.gitignore`) và khỏi image (`.dockerignore`).

### Chuỗi cung ứng
- Tất cả package đều là bản đã phát hành ít nhất 21 ngày; lockfile chỉ trỏ tới `registry.npmjs.org`.
- `npm audit`: **0 lỗ hổng** (cả dev lẫn runtime). `npm audit signatures`: cả 170 package có chữ ký registry hợp lệ.
- Tài nguyên tải ngoài đều được kiểm tra SHA-256 trong `scripts/fetch-assets.sh`.

---

## Bản quyền tài nguyên

| Tài nguyên | Nguồn | Giấy phép |
|---|---|---|
| Gesture Recognizer model + wasm | Google MediaPipe | Apache-2.0 |
| Font Dancing Script, Be Vietnam Pro | Google Fonts qua @fontsource (tự host) | OFL-1.1 |
| 6 mô hình nhà (Fantasy House, Town House, House, Houses — Quaternius; Cottage, Cabin — CreativeTrio) | poly.pizza, tải bởi `fetch-assets.sh` (kiểm SHA-256) | CC0 |
| Nhạc nền | do bạn tự cung cấp | bạn chịu trách nhiệm |

Mã nguồn viết mới hoàn toàn; các mô hình 3D còn lại (cây, xe trượt, tuần lộc, người tuyết, núi, khung ảnh, đèn trời, khinh khí cầu) được dựng bằng hình học thủ tục. Hai repo tham khảo (`moleculemmeng020425/christmas-tree`, không có license; `ektogamat/christmas-threejs`, MIT) chỉ được đọc để tham khảo ý tưởng, không sao chép mã hay tài nguyên.
