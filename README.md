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