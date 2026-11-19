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
