# HIS Phòng Khám Ngoại Trú (Outpatient Clinic HIS - Vietnam)

Hệ thống phần mềm y tế phòng khám ngoại trú xây dựng in-house theo kiến trúc **Modular Monolith + State-driven Architecture**, tích hợp đầy đủ **Cổng Đơn thuốc Quốc gia (`donthuocquocgia.vn`)**.

## Kiến trúc công nghệ
- **Backend:** NestJS (TypeScript), Prisma ORM, PostgreSQL 16 (`JSONB`, GIN/Trigram/B-Tree indexes, DB `CHECK` constraints), Redis 7 + BullMQ (Async Sync & Exponential Backoff Retry `1p → 5p → 15p`).
- **Frontend:** Next.js 15 (App Router), React 19, TailwindCSS 4, Zustand — tối ưu thao tác phím tắt (`F2`, `F4`, `F8`, `Ctrl+S`) giúp bác sĩ khám & kê đơn nhanh dưới 30 giây.
- **Bảo mật & Tuân thủ:** JWT + RBAC chặt chẽ 4 vai trò (`RECEPTIONIST`, `DOCTOR`, `CASHIER`, `ADMIN`), mã hóa AES-256-GCM cho `clinic_token` & `doctor_token`, Audit Log toàn hệ thống.

## Hướng dẫn khởi chạy nhanh (Local Development)

### 1. Khởi chạy PostgreSQL 16 & Redis 7
```bash
docker compose up -d
```

### 2. Khởi chạy Backend (NestJS + Prisma + BullMQ Worker)
```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev
```
- API Base URL: `http://localhost:4000/api/v1`
- Swagger API Docs: `http://localhost:4000/api/docs`

### 3. Khởi chạy Frontend (Next.js)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
- Web Portal: `http://localhost:3000`

### 4. Tài khoản mẫu sau khi chạy `prisma:seed` (Mật khẩu chung: `HisClinic@123`)
| Vai trò RBAC | Username | Phân hệ chính |
|---|---|---|
| `ADMIN` | `admin` | Cấu hình CSKCB, Danh mục BYT, Duyệt hủy phiếu thu, Báo cáo & Audit Log |
| `RECEPTIONIST` | `reception01` | Tiếp nhận bệnh nhân (< 1s) & Quản lý hàng đợi khám |
| `DOCTOR` | `bs.quan` / `bs.lan` | Bàn khám Bác sĩ, Chỉ định CLS, Phòng CLS & Kê đơn liên thông BYT |
| `CASHIER` | `cashier01` | Thu ngân (Công khám / CLS / Thuốc, Tiền mặt & VietQR) & Phát thuốc |

## Trạng thái triển khai (6/6 Bước hoàn tất)
- [x] **Bước 1:** Khởi tạo cấu trúc dự án (Backend & Frontend), Prisma Schema (16 bảng) & PostgreSQL Migration (GIN + CHECK constraints).
- [x] **Bước 2:** Auth & RBAC (4 vai trò) + CRUD Danh mục (CSKCB, Phòng, Bác sĩ, Dịch vụ, Thuốc chuẩn mã quốc gia, ICD-10).
- [x] **Bước 3:** Luồng Tiếp nhận bệnh nhân (`patients`, `visits`) & Quản lý hàng đợi khám (Queue).
- [x] **Bước 4:** Luồng Khám bệnh, Chỉ định CLS & Thu ngân (`service_orders`, `service_results`, `invoices`, kiểm soát `is_paid`, VietQR webhook & ADMIN duyệt hủy phiếu thu).
- [x] **Bước 5:** Phân hệ Kê đơn & Worker liên thông `donthuocquocgia.vn` (mã 14 ký tự BYT, Pre-validation, BullMQ Retry `1p→5p→15p`, Hủy/Tạo lại đơn không ghi đè, in đơn kèm QR quốc gia).
- [x] **Bước 6:** Dashboard Báo cáo doanh thu theo ca/dịch vụ, thống kê mặt bệnh ICD-10 (`JSONB`), giám sát đẩy đơn thuốc quốc gia & Audit Logs.
- [x] **Bước 7:** Phân hệ Cấp STT tự động qua QR & Gọi loa phòng chờ realtime SSE (Quầy tiếp nhận + Phòng khám Bác sĩ) lưu trên PostgreSQL 16.

## Phân hệ Cấp STT & Gọi Loa Phòng Chờ (Quầy tiếp nhận + Phòng khám Bác sĩ)

Hệ thống tích hợp sẵn quy trình lấy số qua mã QR, phiếu điện tử cập nhật realtime (SSE) và màn hình TV đọc loa tiếng Việt cho **cả Quầy tiếp nhận lẫn các Phòng khám bác sĩ**, đồng bộ hoàn toàn theo giao diện ClinicEyes HIS và lấy động tên phòng khám từ `ClinicConfig`.

### 1. Các màn hình công khai (không cần đăng nhập)
| Đường dẫn | Đối tượng sử dụng | Chức năng |
|---|---|---|
| `/dang-ky` | Bệnh nhân (điện thoại) | Quét QR bấm 1 chạm lấy số thứ tự vào Quầy tiếp nhận (`001`, `002`...), chống lấy trùng theo thiết bị (`hq_device_id` + `hq_ticket_id`), tự reset theo ngày (`Asia/Ho_Chi_Minh`) |
| `/phieu/[id]` | Bệnh nhân (điện thoại) | Phiếu điện tử realtime qua SSE: hiển thị số người chờ phía trước, cảnh báo khi đang được gọi, tự xử lý khi hoàn tất / bỏ qua / reset ngày |
| `/qr` | Lễ tân / Quản trị | Poster QR chuẩn A4/A5 in được, tự lấy tên phòng khám từ `ClinicConfig`, hỗ trợ chỉnh nhanh địa chỉ gốc (IP LAN hoặc link HTTPS tunnel) trước khi in |
| `/tv` | Màn hình TV phòng chờ | Hiển thị đồng thời **Quầy tiếp nhận** + **Các phòng khám bác sĩ**, đọc loa tiếng Việt theo hàng đợi FIFO không đè âm (có chuông + `speechSynthesis` dự phòng khi mất mạng TTS). Hỗ trợ lọc nhiều TV: `/tv?mode=reception`, `/tv?mode=rooms`, `/tv?room=PK-MAT-01` |

### 2. Tích hợp trong HIS nội bộ (yêu cầu đăng nhập & RBAC)
- **Tiếp nhận, Gọi số & Hàng đợi hợp nhất (`/reception`)** *(Vai trò: `RECEPTIONIST`, `ADMIN`)*: Thiết kế 3 cột khép kín cho quầy lễ tân — **Cột Quầy gọi số & TV** (`Gọi số tiếp (F9)`, `Gọi lại`, `Bỏ qua`, `Xong`, tab danh sách Chờ / Gần đây hỗ trợ phục hồi số bỏ qua `SKIPPED`, `Reset ngày`, link mở nhanh `/tv`, `/tv?mode=reception`, `/qr`, `/dang-ky`), **Cột Tra cứu bệnh nhân (`F2` / `F4`)**, và **Cột Phân luồng phòng khám** hỗ trợ **Tạo & Thu phí khám ban đầu ngay** (Tiền mặt / VietQR / Thẻ POS / Chuyển khoản, in phiếu thu trực tiếp và tự đẩy lượt khám sang hàng đợi Bác sĩ & TV; Lễ tân chỉ được thu nhóm `EXAMINATION`), kèm tùy chọn tự hoàn tất số quầy đang gọi khi tạo lượt khám (đường dẫn cũ `/quay` tự động chuyển hướng sang `/reception`).
- **Bàn khám Bác sĩ (`/doctor`)** *(Vai trò: `DOCTOR`, `ADMIN`)*: Chọn phòng khám, bấm **Gọi số tiếp** (hoặc phím `F2`), mở nhanh TV theo đúng phòng (`/tv?room=<mã phòng>`), và nút **Gọi loa / Gọi lại loa** cho từng bệnh nhân. Tự động đồng bộ TV khi tiếp nhận mới, thu ngân thu công khám, bác sĩ gọi khám, chỉ định CLS hoặc kê đơn hoàn tất lượt khám.

### 3. Ghi chú triển khai & cấu hình
- **Database Migration:** Chạy `npx prisma migrate deploy` tại `backend/` để áp dụng migration `20261209000000_queue_calling_system` (tạo bảng `reception_tickets` và thêm cột `called_at`, `announce_token` trên `visits`).
- **Tùy chọn URL in QR:** Có thể đặt biến môi trường `NEXT_PUBLIC_QUEUE_BASE_URL` trong `frontend/.env.local` (ví dụ `http://192.168.1.10:3001` hoặc link HTTPS tunnel) hoặc sửa trực tiếp trong ô cấu hình trên trang `/qr` (tự ẩn khi in).



Cho các lần chạy sau (môi trường và database đã sẵn sàng), bạn
  chỉ cần làm theo 3 bước sau:
  ──────
  Bước 1: Mở Docker Desktop & khởi động Database (PostgreSQL +    
  Redis)

  Mở ứng dụng Docker Desktop, chờ trạng thái Engine running, rồi
  chạy trong PowerShell tại thư mục gốc D:\HIS-CLINIC:

    cd D:\HIS-CLINIC
    docker compose up -d

  (Kiểm tra nhanh bằng docker ps — thấy cả his_clinic_postgres và
  his_clinic_redis đang Up là được.)
  ──────
  Bước 2: Khởi động Backend (NestJS — cổng 4000)
  Mở Terminal 1:

    cd D:\HIS-CLINIC\backend
    npm run start:dev

  • API: http://localhost:4000/api/v1
  • Swagger Docs: http://localhost:4000/api/docs
  ──────
  Bước 3: Khởi động Frontend (Next.js — cổng 3000)

  Mở Terminal 2:

    cd D:\HIS-CLINIC\frontend
    npm run dev
  • Web Portal: http://localhost:3000

  (Tùy chọn — nếu cần chia sẻ link HTTPS ra ngoài Internet sau khi
  cả Backend & Frontend đã chạy, mở Terminal 3 và chạy
  scripts/start-public-tunnel.ps1: .\scripts\start-public-
  tunnel.ps1.)
  ──────
  Lưu ý quan trọng để KHÔNG mất dữ liệu database
  • Khi muốn dừng hệ thống: chỉ cần bấm Ctrl + C ở 2 cửa sổ
  Backend/Frontend, và dùng docker compose stop (hoặc docker
  compose down).
  • TUYỆT ĐỐI KHÔNG chạy docker compose down -v, docker system
  prune --volumes, hay bấm Clean / Purge data / Reset trong Docker
  Desktop — các thao tác này sẽ xóa volume his-
  clinic_his_postgres_data làm mất toàn bộ dữ liệu DB.
  • Chỉ chạy lại migration/seed khi đổi máy hoặc tạo DB mới:
    cd D:\HIS-CLINIC\backend
    npx prisma migrate deploy
    npm run prisma:seed
  Sau đó import lại 2 file Excel trong backend/prisma/data qua
  giao diện Admin (Danh mục thuốc & Danh mục kỹ thuật).
  • Mẹo sao lưu nhanh DB ra file .sql (nên làm định kỳ):
    docker exec his_clinic_postgres pg_dump -U his_admin
    his_clinic_db > D:\HIS-CLINIC\backup_his.sql