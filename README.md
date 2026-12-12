# NodeFrame

[English Version](#english-version) · [Phiên bản Tiếng Việt](#phiên-bản-tiếng-việt)

---

<a id="english-version"></a>

# English Version

## 1. Project Overview

**NodeFrame** is a full-stack web application for creating, organizing, sharing, and using custom transparent PNG avatar frames and themed frame collections.

- **Frame Creators** sign up or sign in with email & password (Supabase Auth) to upload transparent PNG frames, customize public URL slugs, group existing frames into themed collections, reorder collection galleries, and monitor frame view and download analytics.
- **Frame Participants** can browse published collections and frames without creating an account, upload a personal photo, adjust positioning, zoom, rotation, and mirroring entirely in the browser via the HTML5 Canvas API, and export a lossless PNG avatar at the frame's native resolution.

### Tech Stack (Verified in Repository)

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router (`react-router-dom`), Lucide React (`lucide-react`)
- **Backend:** Express 4 (`server.ts`, executed via `tsx` on port `3000`)
- **Database:** Supabase (PostgreSQL accessed via `@supabase/supabase-js` in `src/db/index.ts`, `src/db/repository.ts`, and `src/db/database.types.ts`, with SQL schema & RPC functions in `supabase/migrations/0001_initial_schema.sql`)
- **Authentication:** Supabase Auth (Email/Password sign-up, sign-in, and password reset via `@supabase/supabase-js` on the client, with `supabase.auth.getUser(token)` verification on the server)

---

## 2. Features

### Public Experience (No Account Required)
- **Homepage (`/`):** Hero spotlight, live database counters (published collections, available frames, total frame views, total avatar downloads), featured collections, recent frames, and a 3-step usage overview.
- **Collections Directory & Detail (`/collections`, `/collections/:slug`):** Searchable directory of published collections and dedicated collection pages displaying cover imagery, descriptions, creator attribution, shareable URL copy action, and an ordered gallery of selectable frames.
- **Frames Directory (`/frames`):** Searchable gallery of all published individual frames.
- **Interactive Avatar Studio (`/frame/:slug`):**
  - Client-side HTML5 Canvas compositing (`photo` underneath, transparent PNG `frame` on top) so participant photos are never uploaded to or stored on the server.
  - Mouse and touch drag-to-reposition, scroll-wheel zoom, multi-touch pinch-to-zoom, zoom slider, and an optional alignment center guide.
  - Non-destructive image transformations via a compact toolbar: **Rotate Left (90° CCW)**, **Rotate Right (90° CW)**, **Flip Horizontally**, **Flip Vertically**, **Reset Rotation**, and **Reset Transformations** (all compatible with zoom and pan).
  - Sample portrait preview option (`/src/assets/images/sample_portrait_student_1797055270464.jpg`).
  - Lossless PNG export preserving original frame dimensions and transparency.
  - External **"The Noders PTNK"** link (`https://www.thenodersptnk.com/`) in desktop and mobile navigation menus opening in a new tab.

### Creator Studio & Dashboard (Sign-In Required)
- **Create Frame (`/create`):** Upload transparent PNG overlays (validated client-side and server-side for PNG magic bytes, 128–4096 px dimensions, and max 5 MB file size, with client-side alpha-channel check), customize slugs, add descriptions, preview against a sample portrait, and publish immediately or save as draft.
- **Creator Dashboard (`/dashboard`):** Aggregate engagement metrics (total views, total downloads, view-to-download conversion rate, frame/collection counts), a 7-day view/download activity breakdown, top-performing frames table, and creator display name editing.
- **Frame Management (`/dashboard/frames`):** Search, filter (`All`, `Published`, `Drafts`), sort (`Most Recent`, `Most Viewed`, `Most Downloaded`), edit metadata, replace frame PNGs, toggle visibility, copy public URLs, and delete frames.
- **Collection Management (`/dashboard/collections`):** Create collections, upload optional cover images (PNG, JPEG, or WebP up to 5 MB), assign existing frames without re-uploading, reorder frames via drag-and-drop or up/down buttons, copy share links, and delete collections while leaving individual frames intact.

### Frame Analytics & Storage
- **Database Schema & RLS (`supabase/migrations/0001_initial_schema.sql`):** Defines `profiles`, `media_assets` (stores uploaded PNG frames and cover images served via `/api/media/:id` with `Cache-Control: public, max-age=31536000, immutable`), `frames` (includes `view_count` and `download_count`), `frame_events`, `collections`, and `collection_frames`. Row Level Security (RLS) is enabled on all tables, and atomic SQL RPC functions (`get_public_home_stats`, `record_frame_view`, `record_frame_download`, `set_creator_collection_frames`) are restricted to `service_role`.
- **Deduplicated Tracking:**
  - Public views on `/frame/:slug` are deduplicated per session (`sessionStorage` + 30-minute server-side window in `frame_events`); dashboard and creator previews do not trigger view counts.
  - Downloads are recorded only after PNG export completes, guarded by an in-flight click lock and unique `attemptId` deduplication.
- **Starter Catalog Seeding:** On the first public catalog request when the `frames` table is empty, `ensureStarterCatalog()` lazily seeds starter collections and programmatically generated `800×800` transparent PNG frames.

---

## 3. Development Setup

### Prerequisites
- **Node.js** (v20+ or v22 recommended; `@types/node` is `^22.14.0`)
- **npm** (or **Bun**, as `bun.lock` is present)
- **Supabase project** (PostgreSQL database + Service Role / Secret key + Anon / Publishable key with Email Auth enabled)

### Step 1: Install Dependencies
```bash
bun install
# or: npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` in the project root (do not commit `.env`; it is ignored by `.gitignore`) and fill in your Supabase credentials:

```env
# Supabase connection (used by server.ts / src/db/index.ts)
SUPABASE_URL="https://your-project-ref.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"

# Supabase client Auth (used by Vite frontend in src/lib/supabase.ts)
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-or-publishable-key"

# Optional
NODE_ENV=development
```

> `src/db/index.ts` also accepts `SUPABASE_SECRET_KEY` as a fallback for `SUPABASE_SERVICE_ROLE_KEY`, and `src/lib/supabase.ts` accepts `VITE_SUPABASE_PUBLISHABLE_KEY` as a fallback for `VITE_SUPABASE_ANON_KEY`. Keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side; never expose it in `VITE_*` variables.

### Step 3: Configure Supabase Auth (Email/Password)
In the **Supabase Dashboard** for your project:
1. Under **Authentication → Providers → Email**, ensure Email sign-in/sign-up is enabled (toggle **Confirm email** depending on whether you want email verification links before first sign-in).
2. Go to **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:3000` (or your production URL).
   - Add `http://localhost:3000/**` (and your production URL `https://your-domain/**`) to **Redirect URLs** (used for email confirmation and password reset links).

### Step 4: Apply the Supabase Database Schema
Run the SQL migrations in `supabase/migrations/` in order (`0001_initial_schema.sql`, `0002_grant_service_role.sql`, and `0003_auth_profiles_sync.sql`) against your Supabase project (via the **Supabase Dashboard → SQL Editor** or `supabase db push` if using the Supabase CLI).

### Step 5: Start the Development Server
```bash
npm run dev
```
This runs `tsx server.ts`, starting the Express API server with Vite middleware on `http://localhost:3000` (bound to `0.0.0.0:3000`).

---

## 4. Build

To compile the production frontend bundle into `dist/` (which also copies `src/assets` to `dist/src/assets`):
```bash
npm run build
```

To remove generated build artifacts:
```bash
npm run clean
```

To build and run the Express server locally in production mode against `dist/` (reproducing Vercel's `dist/` + `/api/*` setup):
```bash
npm run start:prod
# or manually:
# npm run build && NODE_ENV=production npm run start
```

> Note: `npm run preview` runs `vite preview` for static Vite output only and does **not** start Express `/api/*` routes. Use `npm run start:prod` (or `NODE_ENV=production npm run start`) to serve both `/api/*` and `dist/`.

---

## 5. Testing

### Automated Tests
This repository currently **does not include** an automated unit, integration, or end-to-end test framework (there is no `test` script in `package.json`, and no `*.test.*` / `*.spec.*` files exist).

### Static Type Verification & Build Check
Verify TypeScript types across client and server code (`tsconfig.json` / `tsc --noEmit`):
```bash
npm run lint
```

Verify the production Vite build succeeds:
```bash
npm run build
```

### Manual Verification Procedure
1. **Public Browsing & Editor (`/`, `/collections`, `/frames`, `/frame/:slug`):**
   - Start the server (`npm run dev`) and open `http://localhost:3000`.
   - Confirm starter collections and frames appear automatically.
   - Open a frame page, load the sample portrait or upload a photo, test **Rotate Left**, **Rotate Right**, **Flip H**, **Flip V**, **Zoom**, drag/pinch pan, **Reset**, and **Download Avatar**.
   - Verify the exported PNG preserves the frame's native dimensions, transparency, and applied photo transformations.
2. **View & Download Analytics:**
   - Reload `/frame/:slug` within 30 minutes and confirm the view count does not double-increment for the same session.
   - Export an avatar and confirm `downloadCount` increments once per completed download.
3. **Creator Workflows (`/create`, `/dashboard`, `/dashboard/frames`, `/dashboard/collections`):**
   - Sign up or sign in with email & password, publish a transparent PNG frame on `/create`, verify it appears in `/dashboard/frames`, and confirm dashboard previews do not increment public `viewCount`.
   - Create a collection on `/dashboard/collections`, add existing frames, reorder them, verify the public `/collections/:slug` order updates, and verify deleting a collection leaves its individual frames intact.

---

## 6. Production Deployment

The repository uses a **Vite SPA (`dist/`) + Express (`/api/*`)** architecture backed by Supabase (PostgreSQL and Supabase Auth):
- **Vercel:** `vercel.json` builds the Vite frontend into `dist/`, routes all `/api/*` requests to the catch-all Vercel Function in `api/[...route].ts` (which wraps `createApiApp()` from `server.ts`), and rewrites non-`/api` routes to `/index.html` for React Router.
- **Standalone Node.js server:** `tsx server.ts` runs `startServer()` to serve both `/api/*` and `dist/` (reads `process.env.PORT` or defaults to `3000`).

### Required Environment Variables in Production
Configure the following variables on your hosting runtime (note that `VITE_*` variables must be present at `npm run build` time so Vite embeds them into `dist/`):

| Variable | Required | Used By | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Standalone Node only | `server.ts` | Set to `production` when running `tsx server.ts` standalone so Express serves static files from `dist/` instead of Vite dev middleware (automatically set on Vercel). |
| `SUPABASE_URL` | Yes | `src/db/index.ts` | Your Supabase project URL (`https://<project-ref>.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | `src/db/index.ts` | Your Supabase `service_role` key (or `SUPABASE_SECRET_KEY` as fallback). Server-side only; never expose via `VITE_*`. |
| `VITE_SUPABASE_URL` | Yes | `src/lib/supabase.ts` | Your Supabase project URL exposed to the browser client at Vite build time. |
| `VITE_SUPABASE_ANON_KEY` | Yes | `src/lib/supabase.ts` | Your Supabase `anon` / publishable key exposed to the browser client at Vite build time. |
| `DISABLE_HMR` | Optional | `vite.config.ts` | Set to `true` in dev/preview containers where file watching should be disabled. |

*(Note: `.env.example` also contains `GEMINI_API_KEY` and `APP_URL`, which are template placeholders not currently read by the application.)*

### Deploying to Vercel
1. **Provision & Configure Supabase:**
   - Run all migrations in `supabase/migrations/` in order (`0001_initial_schema.sql`, `0002_grant_service_role.sql`, `0003_auth_profiles_sync.sql`) in the Supabase SQL Editor.
   - Under **Authentication → Providers → Email**, ensure Email sign-up/sign-in is enabled.
2. **Set Vercel Environment Variables:**
   In **Vercel Dashboard → Project Settings → Environment Variables**, configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` for **Production** (and **Preview** if desired) before deploying.
3. **Deploy:**
   Import the repository in Vercel (or run `vercel --prod`). Vercel uses `vercel.json` automatically (`npm run build` → `dist/`, plus `api/[...route].ts` for `/api/*`).
4. **Update Supabase Redirect URLs:**
   Once deployed, add `https://<your-vercel-domain>` as **Site URL** and `https://<your-vercel-domain>/**` under **Authentication → URL Configuration → Redirect URLs** in Supabase.

### Deployment Notes & Scaling Caveats
1. **Vercel 4.5 MB Serverless Payload Limit:** Vercel Functions enforce a 4.5 MB limit on HTTP request and response bodies. Base64 uploads via `/api/uploads/frame` and `/api/uploads/cover` or downloads via `/api/media/:id` exceeding ~3.3 MB raw binary (~4.5 MB base64 JSON) will fail on Vercel with `413` unless migrated to direct-to-Supabase Storage uploads.
2. **No Container / PaaS Config:** There is no `Dockerfile`, `cloudbuild.yaml`, `Procfile`, or CI/CD workflow file in the repository for non-Vercel hosts.
3. **`tsx` in `devDependencies`:** Standalone non-Vercel `npm run start` invokes `tsx server.ts` (`tsx` is in `devDependencies`), so keep `devDependencies` installed on standalone Node servers.
4. **Upload Storage Scaling Note:** Frame PNGs and collection covers are stored as base64 strings inside Supabase PostgreSQL (`media_assets` table, max 5 MB per upload locally, `express.json({ limit: '8mb' })`), rather than an external object store (such as Supabase Storage).

---

<a id="phiên-bản-tiếng-việt"></a>

# Phiên bản Tiếng Việt

## 1. Tổng quan dự án

**NodeFrame** là ứng dụng web full-stack dùng để tạo, quản lý, chia sẻ và sử dụng các khung avatar PNG nền trong suốt (transparent PNG) cũng như các bộ sưu tập khung theo chủ đề.

- **Người tạo khung (Frame Creators)** đăng ký hoặc đăng nhập bằng email/mật khẩu (Supabase Auth) để tải lên khung PNG trong suốt, tùy chỉnh đường dẫn công khai (slug), gom các khung có sẵn vào bộ sưu tập theo chủ đề, sắp xếp thứ tự hiển thị và theo dõi thống kê lượt xem, lượt tải xuống.
- **Người tham gia (Frame Participants)** có thể duyệt các bộ sưu tập và khung công khai mà không cần đăng nhập, tải ảnh cá nhân lên, căn chỉnh vị trí, phóng to/thu nhỏ, xoay và lật ảnh hoàn toàn trên trình duyệt bằng HTML5 Canvas API, sau đó tải xuống ảnh PNG giữ nguyên độ phân giải gốc của khung.

### Công nghệ sử dụng (Đã kiểm chứng trong mã nguồn)

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router (`react-router-dom`), Lucide React (`lucide-react`)
- **Backend:** Express 4 (`server.ts`, chạy qua `tsx` tại cổng `3000`)
- **Cơ sở dữ liệu:** Supabase (PostgreSQL qua `@supabase/supabase-js` trong `src/db/index.ts`, `src/db/repository.ts`, `src/db/database.types.ts` và lược đồ SQL / RPC trong `supabase/migrations/0001_initial_schema.sql`)
- **Xác thực:** Supabase Auth (Đăng ký, đăng nhập và đặt lại mật khẩu bằng email/mật khẩu qua `@supabase/supabase-js` ở client; xác thực token qua `supabase.auth.getUser(token)` ở server)

---

## 2. Tính năng

### Trải nghiệm công khai (Không cần tài khoản)
- **Trang chủ (`/`):** Khu vực giới thiệu nổi bật, bảng số liệu trực tiếp từ cơ sở dữ liệu (số bộ sưu tập đã xuất bản, số khung hiện có, tổng lượt xem trang khung, tổng lượt tải avatar), các bộ sưu tập nổi bật, khung mới nhất và hướng dẫn 3 bước.
- **Danh sách & Chi tiết bộ sưu tập (`/collections`, `/collections/:slug`):** Tìm kiếm bộ sưu tập công khai; trang chi tiết hiển thị ảnh bìa, mô tả, tên người tạo, nút sao chép liên kết chia sẻ và lưới các khung theo đúng thứ tự đã cấu hình.
- **Thư viện khung (`/frames`):** Danh sách tất cả các khung công khai hỗ trợ tìm kiếm trực tiếp.
- **Trình chỉnh sửa Avatar (`/frame/:slug`):**
  - Xử lý ghép ảnh hoàn toàn phía client bằng HTML5 Canvas (ảnh người dùng nằm dưới, khung PNG trong suốt nằm trên) — ảnh cá nhân của người tham gia không bị gửi lên hay lưu trữ trên máy chủ.
  - Hỗ trợ kéo để di chuyển bằng chuột/cảm ứng, cuộn chuột để zoom, chụm hai ngón (pinch-to-zoom) trên thiết bị di động, thanh trượt zoom và đường căn giữa tùy chọn.
  - Biến đổi ảnh không phá hủy dữ liệu gốc thông qua thanh công cụ gọn nhẹ: **Xoay trái 90° (Rotate Left)**, **Xoay phải 90° (Rotate Right)**, **Lật ngang (Flip H)**, **Lật dọc (Flip V)**, **Đặt lại góc xoay (Reset Rotation)** và **Đặt lại tất cả biến đổi (Reset)** (kết hợp mượt mà với zoom và kéo vị trí).
  - Tùy chọn dùng thử với ảnh chân dung mẫu (`/src/assets/images/sample_portrait_student_1797055270464.jpg`).
  - Xuất file PNG chất lượng cao giữ nguyên kích thước gốc và độ trong suốt của khung.
  - Liên kết ngoài **"The Noders PTNK"** (`https://www.thenodersptnk.com/`) hiển thị trên thanh điều hướng desktop và mobile, mở trong tab trình duyệt mới.

### Không gian sáng tạo & Quản trị (Yêu cầu đăng nhập)
- **Tạo khung (`/create`):** Tải lên file PNG trong suốt (kiểm tra cả client và server về chữ ký nhị phân PNG, kích thước 128–4096 px, dung lượng tối đa 5 MB, đồng thời kiểm tra kênh alpha ở client), tùy chỉnh slug, thêm mô tả, xem trước trực tiếp cùng ảnh chân dung mẫu và xuất bản ngay hoặc lưu nháp.
- **Bảng điều khiển (`/dashboard`):** Thống kê tổng quan (tổng lượt xem, tổng lượt tải, tỷ lệ chuyển đổi xem sang tải, số lượng khung/bộ sưu tập), biểu đồ hoạt động 7 ngày gần nhất, bảng xếp hạng khung hiệu quả nhất và chỉnh sửa tên hiển thị của người tạo.
- **Quản lý khung (`/dashboard/frames`):** Tìm kiếm, lọc (`Tất cả`, `Đã xuất bản`, `Bản nháp`), sắp xếp (`Mới nhất`, `Xem nhiều nhất`, `Tải nhiều nhất`), sửa thông tin, thay thế ảnh PNG, bật/tắt trạng thái công khai, sao chép URL và xóa khung.
- **Quản lý bộ sưu tập (`/dashboard/collections`):** Tạo bộ sưu tập, tải ảnh bìa tùy chọn (PNG, JPEG hoặc WebP tối đa 5 MB), gắn các khung có sẵn mà không cần tải lại file, sắp xếp thứ tự khung bằng kéo-thả hoặc nút lên/xuống, sao chép URL chia sẻ và xóa bộ sưu tập (các khung bên trong vẫn được giữ nguyên).

### Thống kê & Lưu trữ
- **Cấu trúc CSDL & RLS (`supabase/migrations/0001_initial_schema.sql`):** Định nghĩa các bảng `profiles`, `media_assets` (lưu ảnh khung PNG và ảnh bìa, phân phối tại `/api/media/:id` với header `Cache-Control: public, max-age=31536000, immutable`), `frames` (bao gồm `view_count` và `download_count`), `frame_events`, `collections` và `collection_frames`. Row Level Security (RLS) được bật trên tất cả các bảng, và các hàm SQL RPC (`get_public_home_stats`, `record_frame_view`, `record_frame_download`, `set_creator_collection_frames`) chỉ cấp quyền thực thi cho `service_role`.
- **Chống đếm trùng lặp:**
  - Lượt xem công khai trên `/frame/:slug` được chống trùng theo phiên (`sessionStorage` + cửa sổ 30 phút phía server trong bảng `frame_events`); các lượt xem trong trang quản trị hoặc xem trước khi tạo khung không bị tính vào lượt xem công khai.
  - Lượt tải chỉ được ghi nhận sau khi quá trình xuất PNG hoàn tất, có khóa chống nhấn đúp và mã `attemptId` riêng cho mỗi lần tải.
- **Dữ liệu khởi tạo mẫu:** Khi bảng `frames` chưa có dữ liệu ở lần truy cập công khai đầu tiên, `ensureStarterCatalog()` tự động tạo các bộ sưu tập mẫu và các khung PNG trong suốt kích thước `800×800`.

---

## 3. Hướng dẫn cài đặt môi trường phát triển

### Yêu cầu hệ thống
- **Node.js** (khuyến nghị v20+ hoặc v22; `@types/node` hiện là `^22.14.0`)
- **npm** (hoặc **Bun**, kho lưu trữ có sẵn `bun.lock`)
- **Dự án Supabase** (CSDL PostgreSQL + Service Role / Secret key + Anon / Publishable key, đã bật Email Auth)

### Bước 1: Cài đặt thư viện phụ thuộc
```bash
bun install
# hoặc: npm install
```

### Bước 2: Cấu hình biến môi trường
Sao chép `.env.example` thành `.env` ở thư mục gốc (không commit `.env`; tệp này đã được bỏ qua trong `.gitignore`) và điền thông tin kết nối Supabase:

```env
# Kết nối Supabase (được dùng bởi server.ts / src/db/index.ts)
SUPABASE_URL="https://your-project-ref.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"

# Supabase client Auth (được dùng bởi frontend Vite trong src/lib/supabase.ts)
VITE_SUPABASE_URL="https://your-project-ref.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-or-publishable-key"

# Tùy chọn
NODE_ENV=development
```

> `src/db/index.ts` cũng hỗ trợ biến `SUPABASE_SECRET_KEY` làm giá trị dự phòng cho `SUPABASE_SERVICE_ROLE_KEY`, và `src/lib/supabase.ts` hỗ trợ `VITE_SUPABASE_PUBLISHABLE_KEY` làm giá trị dự phòng cho `VITE_SUPABASE_ANON_KEY`. Chỉ sử dụng `SUPABASE_SERVICE_ROLE_KEY` ở phía server, tuyệt đối không đưa vào các biến `VITE_*`.

### Bước 3: Cấu hình Supabase Auth (Email/Mật khẩu)
Trong **Supabase Dashboard** của dự án:
1. Vào **Authentication → Providers → Email**, đảm bảo đã bật đăng nhập/đăng ký qua Email (tùy chọn bật/tắt **Confirm email** tùy theo bạn có muốn yêu cầu xác nhận email trước khi đăng nhập hay không).
2. Vào **Authentication → URL Configuration**:
   - Đặt **Site URL** là `http://localhost:3000` (hoặc URL production của bạn).
   - Thêm `http://localhost:3000/**` (và URL production `https://your-domain/**`) vào **Redirect URLs** (dùng cho liên kết xác nhận email và đặt lại mật khẩu).

### Bước 4: Áp dụng lược đồ cơ sở dữ liệu Supabase
Chạy lần lượt các file migration trong `supabase/migrations/` (`0001_initial_schema.sql`, `0002_grant_service_role.sql`, và `0003_auth_profiles_sync.sql`) trong **Supabase Dashboard → SQL Editor** (hoặc dùng `supabase db push` nếu dùng Supabase CLI).

### Bước 5: Chạy máy chủ phát triển
```bash
npm run dev
```
Lệnh này chạy `tsx server.ts`, khởi động máy chủ Express tích hợp Vite middleware tại `http://localhost:3000` (lắng nghe trên `0.0.0.0:3000`).

---

## 4. Build dự án

Biên dịch mã nguồn frontend cho môi trường production vào thư mục `dist/` (đồng thời sao chép `src/assets` vào `dist/src/assets`):
```bash
npm run build
```

Xóa các tệp build cũ:
```bash
npm run clean
```

Build và chạy máy chủ Express ở chế độ production phục vụ thư mục `dist/` (mô phỏng giống môi trường Vercel `dist/` + `/api/*`):
```bash
npm run start:prod
# hoặc chạy thủ công:
# npm run build && NODE_ENV=production npm run start
```

> Lưu ý: `npm run preview` chỉ chạy `vite preview` cho phần giao diện tĩnh và **không** khởi chạy các route API `/api/*` của Express. Hãy dùng `npm run start:prod` (hoặc `NODE_ENV=production npm run start`) để phục vụ đồng thời `/api/*` và `dist/`.

---

## 5. Kiểm thử

### Kiểm thử tự động
Kho lưu trữ hiện tại **chưa cấu hình bộ kiểm thử tự động** (chưa có Vitest, Jest, Playwright, script `test` trong `package.json`, hay các tệp `*.test.*` / `*.spec.*`).

### Kiểm tra kiểu tĩnh & Build
Kiểm tra lỗi kiểu TypeScript cho cả frontend và backend (`tsconfig.json` / `tsc --noEmit`):
```bash
npm run lint
```

Kiểm tra quá trình đóng gói production với Vite:
```bash
npm run build
```

### Quy trình kiểm thử thủ công
1. **Duyệt công khai & Trình chỉnh sửa (`/`, `/collections`, `/frames`, `/frame/:slug`):**
   - Khởi chạy máy chủ (`npm run dev`) và mở `http://localhost:3000`.
   - Kiểm tra các bộ sưu tập và khung khởi tạo mẫu hiển thị đầy đủ.
   - Mở một trang khung, thử ảnh chân dung mẫu hoặc tải ảnh cá nhân lên, kiểm tra **Xoay trái**, **Xoay phải**, **Lật ngang**, **Lật dọc**, **Zoom**, kéo/chụm di chuyển, **Đặt lại**, và **Download Avatar**.
   - Kiểm tra file PNG tải về giữ đúng kích thước gốc của khung, giữ vùng trong suốt và áp dụng chính xác các phép biến đổi đã chọn.
2. **Thống kê lượt xem & lượt tải:**
   - Tải lại trang `/frame/:slug` trong vòng 30 phút và xác nhận lượt xem không tăng trùng lặp trong cùng một phiên.
   - Xuất ảnh avatar hoàn chỉnh và xác nhận `downloadCount` tăng đúng 1 lượt cho mỗi lần tải thành công.
3. **Quy trình cho người tạo khung (`/create`, `/dashboard`, `/dashboard/frames`, `/dashboard/collections`):**
   - Đăng ký hoặc đăng nhập bằng email/mật khẩu, tạo một khung PNG trong suốt tại `/create`, kiểm tra khung xuất hiện ở `/dashboard/frames` và xác nhận việc xem trong dashboard không làm tăng `viewCount` công khai.
   - Tạo bộ sưu tập mới tại `/dashboard/collections`, thêm các khung đã có, sắp xếp lại thứ tự, kiểm tra trang `/collections/:slug` hiển thị đúng thứ tự mới và xác nhận việc xóa bộ sưu tập không làm mất các khung thành phần.

---

## 6. Triển khai Production

Ứng dụng sử dụng kiến trúc **Vite SPA (`dist/`) + Express (`/api/*`)** kết hợp Supabase (PostgreSQL và Supabase Auth):
- **Vercel:** `vercel.json` build Vite frontend ra `dist/`, định tuyến toàn bộ yêu cầu `/api/*` tới Vercel Function trong `api/[...route].ts` (gọi `createApiApp()` từ `server.ts`), và rewrite các route không phải `/api` về `/index.html` cho React Router.
- **Máy chủ Node.js độc lập:** `tsx server.ts` chạy `startServer()` để phục vụ cả `/api/*` và `dist/` (đọc `process.env.PORT` hoặc mặc định `3000`).

### Biến môi trường bắt buộc trên Production
Cấu hình các biến sau trên môi trường máy chủ triển khai (lưu ý các biến `VITE_*` cần có sẵn tại thời điểm chạy `npm run build` để Vite nhúng vào `dist/`):

| Biến | Bắt buộc | Thành phần sử dụng | Mô tả |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Khi chạy Node độc lập | `server.ts` | Đặt là `production` khi chạy `tsx server.ts` độc lập để Express phục vụ tệp tĩnh từ `dist/` thay vì Vite dev middleware (Vercel tự thiết lập). |
| `SUPABASE_URL` | Có | `src/db/index.ts` | URL dự án Supabase (`https://<project-ref>.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | `src/db/index.ts` | Khóa `service_role` của Supabase (hoặc `SUPABASE_SECRET_KEY`). Chỉ dùng phía server; tuyệt đối không đưa vào biến `VITE_*`. |
| `VITE_SUPABASE_URL` | Có | `src/lib/supabase.ts` | URL dự án Supabase dùng cho trình duyệt tại thời điểm build Vite. |
| `VITE_SUPABASE_ANON_KEY` | Có | `src/lib/supabase.ts` | Khóa `anon` / publishable của Supabase dùng cho trình duyệt tại thời điểm build Vite. |
| `DISABLE_HMR` | Tùy chọn | `vite.config.ts` | Đặt là `true` trong các môi trường container cần tắt theo dõi file của Vite. |

*(Lưu ý: `.env.example` có sẵn `GEMINI_API_KEY` và `APP_URL` từ template gốc nhưng mã nguồn ứng dụng hiện tại không sử dụng hai biến này.)*

### Triển khai lên Vercel
1. **Khởi tạo & Cấu hình Supabase:**
   - Chạy lần lượt các file migration trong `supabase/migrations/` (`0001_initial_schema.sql`, `0002_grant_service_role.sql`, `0003_auth_profiles_sync.sql`) trong Supabase SQL Editor.
   - Trong **Authentication → Providers → Email**, đảm bảo đã bật Email sign-up/sign-in.
2. **Thiết lập biến môi trường trên Vercel:**
   Trong **Vercel Dashboard → Project Settings → Environment Variables**, thêm `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, và `VITE_SUPABASE_ANON_KEY` cho **Production** (và **Preview** nếu cần) trước khi deploy.
3. **Deploy:**
   Import kho lưu trữ vào Vercel (hoặc chạy `vercel --prod`). Vercel sẽ tự động dùng `vercel.json` (`npm run build` → `dist/`, kết hợp `api/[...route].ts` cho `/api/*`).
4. **Cập nhật Redirect URLs trên Supabase:**
   Sau khi deploy, thêm `https://<your-vercel-domain>` làm **Site URL** và `https://<your-vercel-domain>/**` vào **Authentication → URL Configuration → Redirect URLs** trong Supabase.

### Lưu ý triển khai & mở rộng
1. **Giới hạn payload 4.5 MB trên Vercel Functions:** Vercel Functions giới hạn body HTTP tối đa 4.5 MB cho mỗi request/response. Ảnh upload dạng base64 qua `/api/uploads/frame`, `/api/uploads/cover` hoặc trả về qua `/api/media/:id` lớn hơn ~3.3 MB (tương đương ~4.5 MB base64 JSON) sẽ bị lỗi `413` trên Vercel nếu chưa chuyển sang upload trực tiếp lên Supabase Storage.
2. **Chưa có tệp cấu hình Container / PaaS:** Kho lưu trữ chưa có `Dockerfile`, `cloudbuild.yaml`, `Procfile` hay workflow CI/CD cho các hạ tầng ngoài Vercel.
3. **`tsx` nằm trong `devDependencies`:** Khi chạy máy chủ Node độc lập ngoài Vercel (`npm run start`), `tsx` nằm trong `devDependencies`, nên cần giữ lại `devDependencies` khi cài đặt.
4. **Lưu trữ tệp tải lên trong CSDL:** Ảnh khung PNG và ảnh bìa được lưu dưới dạng chuỗi base64 trong Supabase PostgreSQL (bảng `media_assets`, giới hạn tối đa 5 MB mỗi ảnh ở chế độ local, `express.json({ limit: '8mb' })`), chưa tích hợp dịch vụ lưu trữ đối tượng ngoài (như Supabase Storage).
