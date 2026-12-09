# Thiết kế Tích hợp Hệ thống Cấp STT & Gọi Khám (Quầy Tiếp Nhận + Phòng Khám Bác Sĩ)

**Ngày:** 2026-12-09  
**Dự án:** ClinicEyes HIS (`D:\cliniceyes\HIS-CLINIC`)  
**Nguồn tham khảo:** `https://github.com/Longson2003s/hospital-queue.git`  
**Trạng thái:** Đã phê duyệt (PostgreSQL 16 + Phương án A + Màu ClinicEyes HIS)

---

## 1. Mục đích & Lý do (Intent & Why)

Phòng khám đã xây dựng riêng ứng dụng `hospital-queue` để bệnh nhân quét QR lấy số thứ tự, xem phiếu điện tử trên điện thoại, lễ tân gọi số và màn hình TV phòng chờ tự phát loa tiếng Việt. Tuy nhiên `hospital-queue` đang chạy tách biệt bằng file `data/queue.json`, chỉ phục vụ khâu vào quầy tiếp nhận và không liên thông với dữ liệu lượt khám (`Visit`), phòng khám (`Room`) hay cấu hình phòng khám (`ClinicConfig`) trong **ClinicEyes HIS**.

Tích hợp chức năng này trực tiếp vào **ClinicEyes HIS** để:
- Bệnh nhân có trải nghiệm liền mạch ngay từ lúc bước vào phòng khám (quét QR lấy số tiếp nhận → theo dõi trên điện thoại & TV).
- Lễ tân gọi số vào quầy tiếp nhận ngay trong giao diện HIS (hoặc màn hình `/quay` chuyên dụng) mà không phải mở 2 phần mềm song song.
- Bác sĩ tại các phòng khám (`PK-MAT-01`, `PK-MAT-02`...) gọi bệnh nhân vào khám hoặc **Gọi lại** trực tiếp từ `/doctor`, lập tức hiển thị lên TV phòng chờ và đọc loa tiếng Việt theo đúng số thứ tự & phòng khám.
- Toàn bộ giao diện đồng bộ nhận diện màu sắc y tế của **ClinicEyes HIS** (`#0E7490` / `#0891B2` / `#164E63` / `#F3FAFC`) và tự lấy tên phòng khám từ `ClinicConfig`.

---

## 2. Mục tiêu, Phạm vi loại trừ & Điều cần tránh

### Mục tiêu (Goals)
1. **Hàng đợi Quầy tiếp nhận (Reception Queue):**
   - Bệnh nhân quét QR mở `/dang-ky` (công khai, không cần đăng nhập), bấm 1 nút **"Lấy số thứ tự"** để nhận STT trong ngày (`001`, `002`, ...) và chuyển sang phiếu điện tử `/phieu/[id]`.
   - Chống lấy trùng số trên cùng thiết bị trong ngày (kết hợp `localStorage`, `sessionStorage`, cookie `hq_ticket_id`, Cache API và `deviceKey` gồm IP + User-Agent + screen fingerprint phía server).
   - Phiếu điện tử `/phieu/[id]` cập nhật realtime qua SSE: trạng thái đang chờ + số người phía trước, đang gọi, đã hoàn tất, đã bỏ qua.
   - Poster QR in được tại `/qr` trỏ về đúng đường dẫn `/dang-ky` của domain/LAN/tunnel hiện tại, hiển thị tên phòng khám từ `ClinicConfig`.
   - Lễ tân thao tác đầy đủ: **Gọi số tiếp**, **Gọi lại**, **Bỏ qua**, **Hoàn tất**, **Gọi số cụ thể**, **Reset ngày** — thực hiện được cả ngay trên `/reception` lẫn trang chuyên dụng `/quay`.
2. **Hàng đợi & Gọi loa Phòng khám Bác sĩ (Consultation Room Queue):**
   - Dùng trực tiếp dữ liệu `Visit` (đã có `queueNumber`, `queueDate`, `roomId`, `patient`, `status`) trong PostgreSQL.
   - Khi bác sĩ gọi bệnh nhân vào khám (`POST /consultation/visits/:id/start` hoặc phím tắt `F2`) hoặc bấm nút **Gọi loa / Gọi lại** trên `/doctor`, hệ thống cập nhật thời điểm gọi (`calledAt`) và tăng `announceToken`, phát sự kiện realtime tới TV.
   - Cho phép bác sĩ bấm **Gọi lại** trên bệnh nhân đang khám (`IN_CONSULTATION`) hoặc gọi bệnh nhân đang chờ khám (`WAITING_FOR_DOCTOR` / `WAITING_FOR_CLS` — giữ đúng hành vi `startConsultation` hiện tại của HIS, chỉ chặn khi chưa đóng tiền công khám `WAITING_PAYMENT_EXAM` hoặc đã `CANCELLED`/`COMPLETED`).
3. **Màn hình TV Phòng chờ & Phát loa Tiếng Việt (`/tv`):**
   - Công khai (không yêu cầu đăng nhập), đồng bộ realtime qua SSE (có cơ chế fallback polling khi mất kết nối).
   - Mặc định hiển thị **đồng thời** khu vực **Quầy tiếp nhận** và danh sách các **Phòng khám bác sĩ** đang hoạt động (`RoomType.CONSULTATION`, `isActive = true`).
   - Hỗ trợ lọc hiển thị qua query string để triển khai linh hoạt khi lắp nhiều TV:
     - `/tv` — Tổng hợp cả Quầy tiếp nhận & tất cả phòng khám.
     - `/tv?mode=reception` — Chỉ hiển thị Quầy tiếp nhận.
     - `/tv?mode=rooms` — Chỉ hiển thị các Phòng khám bác sĩ.
     - `/tv?room=PK-MAT-01` — Chỉ hiển thị một phòng khám cụ thể (theo `room.code`).
   - **Hàng đợi đọc loa tuần tự & dự phòng (Audio Queue + Fallback):** khi nhiều quầy/phòng cùng bấm gọi trong cùng thời điểm, các câu thông báo được xếp hàng đọc lần lượt không đè âm lên nhau; có nút **"Bật loa TV"** khi trình duyệt chặn autoplay. Nếu endpoint TTS Google tạm lỗi/mất mạng (429/502), trình duyệt tự phát tiếng chuông báo nhẹ (Web Audio API chime) và thử đọc dự phòng bằng `window.speechSynthesis` (giọng `vi-VN` nếu thiết bị có). *(Đề xuất kỹ thuật)*
   - **Định dạng câu đọc loa:**
     - Quầy tiếp nhận: `"Mời bệnh nhân có số thứ tự [không không một] vào quầy tiếp nhận."`
     - Phòng khám bác sĩ: `"Mời bệnh nhân số thứ tự [không một], [Họ tên bệnh nhân], vào [Tên phòng khám]."`

### Ngoài phạm vi (Non-Goals)
- Không bắt bệnh nhân nhập họ tên/SĐT khi tự lấy số ở `/dang-ky` (giữ trải nghiệm 1 chạm cực nhanh như `hospital-queue`).
- Không liên kết cứng bắt buộc giữa `ReceptionTicket` và `Visit` (lễ tân vẫn có thể tiếp nhận bệnh nhân trực tiếp không qua lấy số QR, hoặc gọi số rồi mới tra cứu/tạo `Visit` bình thường).
- Không thay đổi luồng thu ngân, CLS, kê đơn thuốc quốc gia hay đơn kính hiện có.
- Không mở gọi loa cho phòng CLS, Thu ngân, Dược hoặc Quầy Kính ở đợt này (chỉ Quầy tiếp nhận + Phòng khám `CONSULTATION`).

### Điều cần tránh (Anti-Goals)
- Không để màn hình công khai (`/dang-ky`, `/phieu/[id]`, `/qr`, `/tv`) bị chặn bởi trang `/login` hoặc để lộ dữ liệu nhạy cảm của bệnh nhân (không trả `phone`, `cccd`, `address`, `dob`, bệnh án, chẩn đoán ra API công khai; phòng khám chỉ hiển thị STT + `fullName` + tên phòng).
- Không để mất hoặc xóa dữ liệu DB hiện hữu; migration chỉ thêm mới bảng/cột an toàn.
- Không để âm thanh gọi của 2 phòng phát chồng lên nhau gây nhiễu ở phòng chờ.
- Không hardcode `http://localhost:3001` vào mã QR (phải sinh động theo host/protocol thực tế để hoạt động qua LAN hoặc Cloudflare/ngrok tunnel).

---

## 3. Ràng buộc hệ thống (Constraints)

1. **Kiến trúc công nghệ hiện tại:**
   - Backend: NestJS 11 + Prisma 6 + PostgreSQL 16 + Redis 7 (`backend/src`, global prefix `/api/v1`, `JwtAuthGuard` + `RolesGuard` toàn cục).
   - Frontend: Next.js 15 App Router + React 19 + TailwindCSS 4 (`frontend/src`, cổng 3001, rewrite `/api/v1/*` sang `BACKEND_INTERNAL_URL`).
2. **Bảo mật & RBAC:**
   - Mọi endpoint thao tác điều khiển hàng đợi (gọi số, gọi lại, bỏ qua, hoàn tất, reset ngày) **bắt buộc** xác thực JWT và phân quyền đúng vai trò:
     - Quầy tiếp nhận: `RECEPTIONIST`, `ADMIN`
     - Phòng khám bác sĩ: `DOCTOR`, `ADMIN`
   - Endpoint công khai chỉ dùng `@Public()` cho các tác vụ đọc hiển thị TV, tự lấy số, xem phiếu cá nhân, phát TTS và tạo QR.
3. **Múi giờ nghiệp vụ:** Toàn bộ reset STT theo ngày dùng `Asia/Ho_Chi_Minh` qua helper sẵn có `getLocalDateOnly()` (`backend/src/common/utils/date.util.ts`).
4. **Ngôn ngữ thiết kế:** Đồng bộ hoàn toàn palette ClinicEyes HIS (`#0E7490` primary strong, `#0891B2` primary, `#164E63` foreground, `#F3FAFC` background, `#ECFEFF` tint, `#059669` accent, font `Figtree` + `Noto Sans`, hỗ trợ in `@media print` cho `/qr`).
5. **An toàn mạng TTS:** Endpoint proxy TTS phải giới hạn độ dài văn bản (tối đa 250 ký tự) và cache LRU trong bộ nhớ (tối đa 200 câu) để tránh lạm dụng làm open proxy.

---

## 4. Các phương án đã cân nhắc (Approaches)

### Phương án A — Tích hợp trực tiếp vào NestJS + PostgreSQL + SSE Realtime *(Đã chọn)*
- Thêm bảng `reception_tickets` và 2 cột `called_at`, `announce_token` trên `visits` qua 1 Prisma migration.
- Xây dựng `QueueModule` trong NestJS quản lý cả 2 luồng hàng đợi, phát sự kiện realtime qua SSE (`EventEmitter`/Subject in-memory) mỗi khi có thay đổi từ Quầy tiếp nhận, Tiếp nhận tạo `Visit`, Thu ngân thanh toán mở khóa khám (`WAITING_FOR_DOCTOR`), hoặc Bác sĩ gọi/hoàn tất khám.
- Next.js cung cấp các trang công khai (`/dang-ky`, `/phieu/[id]`, `/qr`, `/tv`) và nhúng điều khiển trực tiếp vào `/reception`, `/doctor`, kèm trang `/quay`.
- **Đánh đổi:** Cần 1 migration Prisma, đổi lại có 1 nguồn dữ liệu chuẩn trên PostgreSQL, hỗ trợ "Gọi lại" chuẩn xác ở phòng bác sĩ, đồng bộ tức thời không lệch tiến trình.

### Phương án B — Giữ `data/queue.json` ở Next.js + Poll API phòng khám
- Giữ nguyên Next.js API routes đọc/ghi file JSON cho quầy tiếp nhận; màn hình `/tv` poll thêm `GET /reception/queue/board`.
- **Đánh đổi:** Không cần migration DB, nhưng không ghi nhận được sự kiện "Gọi lại" từ bác sĩ, dữ liệu tách 2 nơi, khó đồng bộ realtime và dễ lỗi khi triển khai thực tế.

**Quyết định:** Người dùng chọn **Phương án A** và yêu cầu **đồng bộ màu sắc theo ClinicEyes HIS**.

---

## 5. Thiết kế Kiến trúc & Dữ liệu

### 5.1. Thay đổi Prisma Schema (`backend/prisma/schema.prisma`)

1. **Thêm enum `ReceptionTicketStatus`:**
   ```prisma
   enum ReceptionTicketStatus {
     WAITING
     CALLING
     DONE
     SKIPPED
   }
   ```

2. **Thêm model `ReceptionTicket` (`reception_tickets`):**
   - `id`: `String @id @default(uuid()) @db.Uuid`
   - `queueDate`: `DateTime @map("queue_date") @db.Date`
   - `sequenceNumber`: `Int @map("sequence_number")` (số thứ tự nguyên tăng dần trong ngày: `1, 2, 3...`)
   - `ticketNumber`: `String @map("ticket_number") @db.VarChar(16)` (hiển thị chuẩn 3 chữ số: `"001"`, `"002"`, ...)
   - `status`: `ReceptionTicketStatus @default(WAITING)`
   - `deviceKey`: `String? @map("device_key") @db.VarChar(512)` (ưu tiên token thiết bị riêng theo trình duyệt `hq_device_id` để tránh trùng giữa 2 điện thoại giống nhau qua cùng Wi-Fi NAT phòng khám)
   - `calledAt`: `DateTime? @map("called_at") @db.Timestamptz(6)`
   - `announceToken`: `Int @default(0) @map("announce_token")`
   - `calledById`: `String? @map("called_by_id") @db.Uuid` (optional relation tới `User`, `onDelete: SetNull`)
   - `createdAt`, `updatedAt`
   - Constraints & Indexes:
     - `@@unique([queueDate, sequenceNumber])`
     - `@@index([queueDate, status, sequenceNumber])`
     - `@@index([queueDate, deviceKey])`

3. **Bổ sung 2 cột vào model `Visit` (`visits`):**
   - `calledAt`: `DateTime? @map("called_at") @db.Timestamptz(6)`
   - `announceToken`: `Int @default(0) @map("announce_token")`
   - Hai cột có giá trị mặc định (`NULL` / `0`), hoàn toàn tương thích ngược với dữ liệu `Visit` hiện có.

### 5.2. Backend `QueueModule` (`backend/src/modules/queue/`)

`QueueModule` được export (hoặc `@Global()` nhẹ tương tự `AuditModule`) để `ReceptionService`, `BillingService`, và `ConsultationService` có thể gọi `queueEvents.notifyChange()` ngay sau khi trạng thái lượt khám thay đổi (tạo lượt khám mới, chuyển phòng, hủy lượt khám, thu tiền công khám chuyển sang `WAITING_FOR_DOCTOR`, bác sĩ bắt đầu khám / gọi lại / chỉ định CLS / hoàn tất khám).

#### Luồng sự kiện realtime (Event Bus + SSE)
- `QueueEventsService` dùng RxJS `Subject<void>` (RxJS đã cài sẵn trong `backend/package.json`) để broadcast tín hiệu thay đổi.
- `GET /api/v1/queue/stream` (`@Public()`, `@Sse()` hoặc raw Express response với `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`):
  - Gửi ngay 1 snapshot `PublicQueueSnapshot` khi client vừa kết nối.
  - Tự động đẩy snapshot mới mỗi khi có sự kiện thay đổi (debounce nhẹ ~100ms để gộp nhiều cập nhật liên tiếp).
  - Gửi comment `: ping\n\n` mỗi 15 giây để giữ kết nối qua proxy/tunnel.
- **Lưu ý proxy Next.js:** Để tránh bộ đệm rewrite của Next.js làm trễ SSE hoặc sai `Host` khi tạo QR, frontend có 2 Route Handler mỏng:
  - `frontend/src/app/api/queue/stream/route.ts`: forward trực tiếp luồng SSE từ `${BACKEND_INTERNAL_URL}/api/v1/queue/stream` về trình duyệt (không buffer).
  - `frontend/src/app/api/queue/qr/route.ts`: dùng thư viện `qrcode` đọc query `?origin=` (nếu người dùng nhập thủ công trên `/qr`, chỉ chấp nhận `http://` hoặc `https://`), hoặc `NEXT_PUBLIC_QUEUE_BASE_URL`, hoặc `x-forwarded-host`/`host` & `x-forwarded-proto` của request vào frontend để sinh ảnh PNG QR trỏ chính xác tới `${origin}/dang-ky`. *(Đề xuất kỹ thuật — xử lý cả trường hợp nhân viên mở `/qr` từ `localhost:3001` muốn in QR theo IP LAN hoặc link Cloudflare tunnel)*

#### Cấu trúc dữ liệu trả về `PublicQueueSnapshot`
```ts
export interface PublicQueueSnapshot {
  date: string; // YYYY-MM-DD (VN timezone)
  clinic: {
    name: string;
    subtitle: string;
  };
  reception: {
    calling: PublicReceptionTicket | null;
    waiting: PublicReceptionTicket[];
    recent: PublicReceptionTicket[]; // 8 phiếu DONE/SKIPPED gần nhất
    counts: {
      waiting: number;
      calling: number;
      done: number;
    };
  };
  rooms: PublicRoomQueue[];
}

export interface PublicReceptionTicket {
  id: string;
  stt: string; // "001"
  status: 'WAITING' | 'CALLING' | 'DONE' | 'SKIPPED';
  createdAt: string;
  calledAt: string | null;
  announceToken: number;
}

export interface PublicRoomQueue {
  room: {
    id: string;
    code: string;
    name: string;
    department: string;
  };
  calling: PublicRoomVisit | null; // Visit IN_CONSULTATION (ưu tiên calledAt mới nhất)
  waiting: PublicRoomVisit[];      // Visit WAITING_FOR_DOCTOR (sắp xếp theo queueNumber tăng dần)
  waitingClsCount: number;         // Số BN đang chờ CLS (WAITING_FOR_CLS — không trộn vào danh sách gọi tự động call-next/F2)
  counts: {
    waiting: number;
    inConsultation: number;
    waitingCls: number;
  };
}

export interface PublicRoomVisit {
  id: string;
  queueNumber: number;
  stt: string; // padStart(2, '0'), VD: "01"
  patientName: string; // Chỉ họ tên — không lộ SĐT/CCCD/địa chỉ/chẩn đoán
  status: 'WAITING_FOR_DOCTOR' | 'IN_CONSULTATION';
  calledAt: string | null;
  announceToken: number;
}
```

#### Danh sách API Endpoints (`/api/v1/queue/*`)

| Method | Path | Auth / RBAC | Mục đích |
|---|---|---|---|
| `GET` | `/queue/public` | `@Public()` | Lấy `PublicQueueSnapshot` hiện tại (Quầy tiếp nhận + các Phòng khám) |
| `GET` | `/queue/stream` | `@Public()` | SSE stream đẩy `PublicQueueSnapshot` realtime |
| `POST` | `/queue/reception/register` | `@Public()` | Bệnh nhân lấy số tiếp nhận (chống trùng theo `ticketId` / cookie / `deviceKey`), trả về `PublicReceptionTicket` + set cookie `hq_ticket_id` |
| `GET` | `/queue/reception/my-ticket` | `@Public()` | Kiểm tra thiết bị đã có phiếu trong ngày chưa (`?id=...&fp=...` + cookie) |
| `GET` | `/queue/reception/ticket/:id` | `@Public()` | Lấy chi tiết 1 phiếu trong ngày (404 nếu không tồn tại hoặc khác ngày) |
| `POST` | `/queue/reception/action` | `RECEPTIONIST`, `ADMIN` | Điều khiển quầy tiếp nhận: `action`: `'next' \| 'call' \| 'recall' \| 'skip' \| 'complete' \| 'reset'`, kèm `id?` |
| `POST` | `/queue/rooms/visits/:id/call` | `DOCTOR`, `ADMIN` | Gọi hoặc **Gọi lại** bệnh nhân vào phòng khám (chặn nếu `WAITING_PAYMENT_EXAM` / `CANCELLED` / `COMPLETED`; cho phép gọi cả `WAITING_FOR_DOCTOR`, `WAITING_FOR_CLS` để chuyển sang `IN_CONSULTATION`, hoặc `IN_CONSULTATION` để gọi lại; luôn cập nhật `calledAt = now` và `announceToken += 1`; không khóa cứng bác sĩ theo 1 phòng để hỗ trợ trực thay phòng, nhất quán với `startConsultation`) |
| `POST` | `/queue/rooms/:roomId/call-next` | `DOCTOR`, `ADMIN` | Gọi bệnh nhân `WAITING_FOR_DOCTOR` có `queueNumber` nhỏ nhất trong phòng `roomId` vào khám & phát loa (giữ đúng hành vi `F2` hiện có) |
| `GET` | `/queue/tts` | `@Public()` | Proxy âm thanh MP3 tiếng Việt từ Google Translate TTS (`?text=...`, giới hạn <= 250 ký tự, cache 200 câu trong RAM) |

#### Quy tắc nghiệp vụ chi tiết
1. **Chống lấy trùng ở Quầy tiếp nhận *(Đề xuất kỹ thuật tránh trùng Wi-Fi NAT)*:**
   - Trình duyệt bệnh nhân sinh/lưu `deviceId` ngẫu nhiên (`hq_device_id`, đồng bộ giữa cookie + localStorage) cùng `ticketId` (localStorage + sessionStorage + cookie + Cache API).
   - Nếu client gửi `ticketId` khớp với phiếu **đang hoạt động (`WAITING` hoặc `CALLING`)** trong ngày hôm nay → trả về phiếu đó (không cấp số mới).
   - Nếu không có `ticketId` nhưng `deviceKey` (`hq_device_id`) đang có phiếu `WAITING` hoặc `CALLING` trong ngày hôm nay → trả về phiếu đó.
   - Khi phiếu trước đã `DONE` hoặc `SKIPPED`, thiết bị vẫn có thể lấy số mới nếu bệnh nhân quay lại/lấy giúp người nhà; riêng phiếu `SKIPPED`, bệnh nhân còn có thể nhờ lễ tân bấm **Gọi lại** ngay từ danh sách đã bỏ qua trên `/quay` để không bị kẹt.
   - Khi sinh số mới trong transaction: lấy `MAX(sequenceNumber)` trong `queueDate` hiện tại + 1, xử lý retry nếu đụng unique constraint khi nhiều người bấm cùng lúc.
2. **Hành động ở Quầy tiếp nhận (`/queue/reception/action`):**
   - `next`: chuyển phiếu đang `CALLING` (nếu có) → `DONE`; lấy phiếu `WAITING` có `sequenceNumber` nhỏ nhất → `CALLING`, cập nhật `calledAt = now`, `announceToken += 1`.
   - `call` (`id`): cho phép gọi phiếu đang ở trạng thái `WAITING` hoặc `SKIPPED` (phục hồi người bị bỏ qua); chuyển các phiếu đang `CALLING` khác → `WAITING` (giữ đúng hành vi `hospital-queue` để không làm mất lượt người cũ), chuyển phiếu `id` → `CALLING`, cập nhật `calledAt`, `announceToken += 1`.
   - `recall` (`id?`): tìm phiếu `id` hoặc phiếu đang `CALLING` (chỉ khi chưa `DONE`/`SKIPPED`), giữ `CALLING`, cập nhật `calledAt`, `announceToken += 1`.
   - `skip`: chuyển phiếu đang `CALLING` → `SKIPPED`, tự động gọi phiếu `WAITING` tiếp theo (nếu có).
   - `complete` (`id?`): chuyển phiếu `id` hoặc phiếu đang `CALLING` → `DONE`.
   - `reset`: xóa toàn bộ `ReceptionTicket` của ngày hôm nay (ghi `AuditLog`, không đụng dữ liệu `Visit`).
3. **Đồng bộ gọi loa khi bác sĩ thao tác ở `/doctor`:**
   - Khi bác sĩ gọi `POST /consultation/visits/:id/start` (bấm vào bệnh nhân chờ hoặc nhấn phím `F2`): nếu `visit.status` chuyển từ `WAITING_FOR_DOCTOR` hoặc `WAITING_FOR_CLS` sang `IN_CONSULTATION`, tự động cập nhật `calledAt = now` và `announceToken += 1`, đồng thời gọi `queueEvents.notifyChange()` để TV lập tức hiện & đọc loa!
   - Nếu bác sĩ mở lại 1 bệnh nhân đã ở sẵn `IN_CONSULTATION` (chỉ để xem/nhập bệnh án), `startConsultation` **không** tự đọc loa lại; bác sĩ chỉ phát loa lại khi chủ động bấm nút **"Gọi loa"** / **"Gọi lại"** (`POST /queue/rooms/visits/:id/call`).
   - Khi bác sĩ hoàn tất khám (`completeVisit`), tạo chỉ định CLS (`createClsOrders`), hoặc kết quả CLS về, `queueEvents.notifyChange()` được gọi để TV cập nhật danh sách chờ tức thì.

### 5.3. Thiết kế Frontend & Giao diện

Tất cả màu sắc dùng hệ token ClinicEyes HIS:
- Primary / Header / Highlight: `#0E7490` / `#0891B2` (cyan y tế)
- Dark background TV: `#082F49` / `#0B141D` với thẻ đang gọi gradient `#0E7490 → #0891B2`, badge phòng khám nổi bật `#10B981` / `#22D3EE`
- Surface light (mobile `/dang-ky`, `/phieu/[id]`, `/qr`): nền `#F3FAFC`, thẻ trắng viền `#CBE4EC`, chữ chính `#164E63`

#### Các màn hình công khai (KHÔNG bọc `AppShell`, KHÔNG redirect `/login`)
1. **`/dang-ky` (Mobile-first):**
   - Hiển thị logo/tên phòng khám từ `ClinicConfig`, ngày khám hôm nay.
   - Tự kiểm tra phiếu đã có trong ngày qua `GET /api/v1/queue/reception/my-ticket` + local storage/cookie/Cache API; nếu có tự chuyển sang `/phieu/[id]`.
   - 1 nút lớn **"Lấy số thứ tự"** màu `#0E7490`.
2. **`/phieu/[id]` (Mobile-first):**
   - Phiếu số thứ tự viền nét đứt màu `#0891B2`, số STT cực lớn (`text-7xl`), giờ cấp phiếu.
   - Khung trạng thái realtime qua SSE: đang gọi ("Đang gọi số của bạn. Vui lòng đến quầy tiếp nhận."), số người phía trước ("Còn khoảng X người trước bạn. Theo dõi trên TV."), đã xong, đã bỏ qua.
3. **`/qr` (Poster in A4/A5):**
   - Hiển thị tên phòng khám (`ClinicConfig.clinicName`), hướng dẫn quét QR, ảnh QR từ `/api/queue/qr`, URL công khai bên dưới.
   - Có ô chỉnh nhanh địa chỉ gốc QR (mặc định `NEXT_PUBLIC_QUEUE_BASE_URL || window.location.origin`, ẩn khi in với `print:hidden`) và nút **"In poster QR"** để nhân viên mở trên `localhost:3001` vẫn có thể điền IP LAN hoặc link tunnel khi cần in poster. *(Đề xuất kỹ thuật)*
4. **`/tv` (Màn hình TV phòng chờ):**
   - Header: tên phòng khám, đồng hồ giờ hiện tại, trạng thái kết nối realtime (`Trực tuyến` / `Đang kết nối...`), nút **"Bật loa TV"** (hiện khi trình duyệt chặn autoplay, hoặc click bất kỳ đâu để mở khóa âm thanh).
   - Bố cục mặc định (cả 2 khu vực):
     - **Cột trái — Quầy tiếp nhận:** Thẻ lớn **"ĐANG GỌI — QUẦY TIẾP NHẬN"** với STT khổng lồ + danh sách các số tiếp theo đang chờ.
     - **Cột phải — Các Phòng khám Bác sĩ:** Mỗi phòng `CONSULTATION` là 1 thẻ rõ ràng gồm: Tên phòng, trạng thái **Đang gọi** (STT `#01` + Họ tên bệnh nhân, hiệu ứng nhấp nháy/highlight khi vừa được gọi), danh sách bệnh nhân **Chờ khám tiếp theo** (tối đa 4–5 người) + bộ đếm đang chờ.
   - Hỗ trợ query `?mode=reception`, `?mode=rooms`, `?room=PK-MAT-01` để phóng to toàn màn hình theo nhu cầu từng TV.
   - **Bộ phát loa tuần tự (`frontend/src/lib/queue-speech.ts`):**
     - Theo dõi `announceToken` của Quầy tiếp nhận và từng `Visit` ở mỗi phòng khám (bỏ qua lần load đầu tiên để không đọc lại các số cũ khi F5 TV).
     - Khi phát hiện token mới (hoặc tăng), đẩy câu thông báo vào hàng đợi FIFO; phát từng audio `/api/v1/queue/tts?text=...` nối tiếp nhau (chờ `ended` hoặc timeout an toàn) để không bao giờ bị đọc đè.

#### Tích hợp trong giao diện HIS nội bộ (có `AppShell` + RBAC)
1. **Trang chuyên dụng `/quay` (`RECEPTIONIST`, `ADMIN`):**
   - Giao diện quầy gọi số đầy đủ trong `AppShell`: hiển thị số đang gọi lớn, 4 nút **Gọi số tiếp / Gọi lại / Bỏ qua / Hoàn tất**, danh sách số chờ kèm nút **Gọi số này**, danh sách số đã bỏ qua/hoàn tất gần đây (phiếu `SKIPPED` có nút **Gọi lại** để phục hồi lượt), nút **Reset ngày**, và liên kết mở tab mới `/tv`, `/qr`, `/dang-ky`.
2. **Tích hợp ngay trên `/reception` (`RECEPTIONIST`, `ADMIN`):**
   - Thêm 1 thanh/panel gọn **"Gọi số Quầy tiếp nhận"** ở đầu trang `/reception`: hiện STT đang gọi, số người đang chờ, các nút nhanh **Gọi tiếp**, **Gọi lại**, **Bỏ qua**, **Hoàn tất**, cùng nút mở nhanh `/tv`, `/qr`, `/quay` trong tab mới — giúp lễ tân vừa bấm gọi số vừa tra cứu/tạo lượt khám trên cùng 1 màn hình.
3. **Tích hợp ngay trên `/doctor` (`DOCTOR`, `ADMIN`):**
   - Thêm bộ chọn **Phòng khám** gọn ở đầu cột hàng đợi (lấy từ `/catalogs/rooms?roomType=CONSULTATION&isActive=true`, mặc định chọn phòng `defaultRoomId` của bác sĩ hoặc phòng đầu tiên nếu tài khoản là `ADMIN`/chưa gán phòng mặc định). *(Đề xuất kỹ thuật)*
   - Trên thanh công cụ đầu hàng đợi phòng khám: thêm nút **"Gọi số tiếp"** (gọi `POST /queue/rooms/:roomId/call-next` cho phòng đang chọn) và link mở nhanh TV của đúng phòng đang khám (`/tv?room=<roomCode>`).
   - Trên từng bệnh nhân trong hàng đợi (và trên header bệnh nhân đang mở khám): thêm nút nhỏ **Gọi loa / Gọi lại** (icon loa `Volume2`) để bác sĩ chủ động bấm gọi lại bệnh nhân lên TV bất cứ lúc nào.
4. **Thanh điều hướng `AppShell` & `i18n`:**
   - Thêm mục **"Quầy gọi số & TV"** (`/quay`) vào nhóm `Quy trình Lâm sàng Mắt` dành cho `RECEPTIONIST`, `ADMIN` (và hỗ trợ cả tiếng Việt / tiếng Anh trong `i18n.ts`).

---

## 6. Phần để lại cho bước lập kế hoạch & triển khai (Left to the Builder)

- Cách tổ chức chi tiết component React con (ví dụ tách `ReceptionCallerBar.tsx`, `usePublicQueue.ts`, `queue-client-ticket.ts`).
- Chọn icon cụ thể từ `lucide-react` và chi tiết responsive cho màn hình mobile/tablet/TV 16:9.
- Cơ chế kiểm thử (unit test cho `QueueService` + `queue-speech.ts`, kiểm thử build `nest build` và `next build`, xác minh thực tế SSE & TTS).
- Tối ưu debounce SSE và cleanup listener khi client ngắt kết nối.
