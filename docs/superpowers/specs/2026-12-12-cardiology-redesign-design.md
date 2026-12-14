# Thiết kế Chuyển đổi Hệ thống HIS sang Chuyên khoa Nội Tổng Hợp — Nội Tim Mạch (Phòng khám Muống Biển — BS. Bùi Ánh)

- **Ngày:** 2026-12-12
- **Nhánh:** `cliniceyesdranh` (không ảnh hưởng nhánh `cliniceyesdrthoai` và DB cổng `5433`)
- **Phạm vi:** Backend (NestJS + Prisma/PostgreSQL `his_clinic_db` cổng `5432`) & Frontend (Next.js App Router)

---

## 1. Mục tiêu & Lý do (Intent & Why)

Nhánh `cliniceyesdranh` được tách từ `cliniceyesdrthoai` để thừa hưởng các cải tiến vận hành mới nhất (thu ngân gộp theo bệnh nhân, tiếp nhận nhanh + tạo lượt khám, liên thông Cổng Đơn thuốc Quốc gia, cấu hình mẫu phiếu in, thông báo toast toàn cục, nút hiện/ẩn mật khẩu). Tuy nhiên, toàn bộ giao diện chuyên môn, danh mục mẫu CLS, mẫu dặn dò kê đơn và nhận diện thương hiệu vẫn đang là **Phòng khám Mắt BS. Thoại**.

Mục tiêu của đợt thiết kế lại này là chuyển đổi toàn diện `cliniceyesdranh` thành **Trạm làm việc Nội Tổng Hợp — Nội Tim Mạch thực chiến** cho **Phòng khám Nội Tổng Hợp Muống Biển — BS. Bùi Ánh** (`maCskcb: 79EWP`, giờ khám 17:00–21:00 T2–T7 & 07:00–21:00 CN):
- Loại bỏ hoàn toàn yếu tố chuyên khoa Mắt/Kính thuốc khỏi trải nghiệm người dùng để nhân viên y tế không bị rối màn hình.
- Tối ưu tốc độ thao tác phòng mạch buổi tối cho bác sĩ Nội Tim Mạch: cảnh báo phân độ Tăng huyết áp tự động, ghi nhận khám tim–phổi & NYHA bằng 1-click, tra cứu nhanh diễn tiến sinh hiệu qua các lần tái khám kèm tái sử dụng đơn thuốc mạn tính, trả & in kết quả Điện tim (ECG) / Siêu âm tim / Siêu âm tổng quát / Xét nghiệm chuẩn A4.

---

## 2. Phạm vi: Goals, Non-goals & Anti-goals

### Goals (Phải đạt)
1. **Branding & Dọn sạch UI Mắt/Kính trên toàn app:**
   - Cập nhật nhận diện mặc định (`clinic-defaults.ts`, `i18n.ts`, `layout.tsx`, `login/page.tsx`, `page.tsx`, `print-form-templates.ts`) sang **Phòng khám Nội Tổng Hợp Muống Biển — BS. Bùi Ánh**.
   - Ẩn/bỏ hoàn toàn tuyến **Quầy Kính thuốc (`/optical`)** khỏi sidebar `AppShell`, trang chủ, lọc hóa đơn `OPTICAL` khỏi bộ lọc chính của Thu ngân (vẫn giữ tương thích dữ liệu cũ nếu có), ẩn tab **Master Data Kính** và tab cấu hình mẫu **OP002_BYT** trong Admin.
2. **Màn hình Bác sĩ Nội Tim Mạch (`doctor/page.tsx`):**
   - Tái cấu trúc thành **3 khối lâm sàng gọn nhẹ** (thay cho 5 khối cũ của Mắt):
     - **Khối 1 (mở mặc định): Sinh hiệu, Khám Tim Mạch & Chẩn đoán ICD-10** — tích hợp cảnh báo tự động phân độ Huyết áp (ESC/VNHA), BMI tự tính, chọn nhanh triệu chứng/nguy cơ tim mạch & NYHA I–IV, khám tim–phổi có nút "1-click Bình thường", chẩn đoán sơ bộ & mã ICD-10.
     - **Khối 2: Chỉ định Cận Lâm Sàng (CLS) & Kết quả** — chỉ định Điện tim, Siêu âm tim/Doppler tim, Siêu âm ổ bụng/tuyến giáp/tiết niệu, Xét nghiệm, Thủ thuật; xem kết quả trả về và **in Phiếu Kết Quả CLS** ngay từ màn hình Bác sĩ.
     - **Khối 3: Kê đơn Thuốc Nội khoa & Liên thông BYT (`OP004_BYT`)** — bỏ trường chọn Mắt phải/trái (`eyeSide`), đổi bộ lọc nhóm thuốc, mẫu ghi chú nhanh và dặn dò sang Nội Tim Mạch, giữ đầy đủ liên thông `donthuocquocgia.vn`.
3. **Lịch sử khám & Diễn tiến Tim Mạch (`PatientCardiologyHistoryModal`):**
   - Thay thế nút "Bệnh án mắt cũ" bằng nút **"Bệnh án & Diễn tiến Tim Mạch"**.
   - Hiển thị lịch sử các lượt khám gần nhất (tối đa 20 lượt): bảng xu hướng **Huyết áp (mmHg) — Nhịp tim (l/p) — SpO₂ (%) — Cân nặng/BMI — Đường huyết (nếu có trong CLS)**, phân độ HA mỗi lần khám, chẩn đoán ICD-10, kết quả CLS, và danh sách đơn thuốc cũ có nút **"Kê lại đơn này"** đẩy thẳng vào `PrescriptionPanel`.
4. **Phòng CLS Nội Tim Mạch (`cls/page.tsx`) & In Phiếu Kết Quả CLS (`ClsResultPrintModal`):**
   - Thay `EYE_CLS_TEMPLATES` bằng 5 mẫu nhập nhanh chuẩn theo đúng dịch vụ Muống Biển: **Ghi điện tim thường (ECG 12 chuyển đạo)**, **Siêu âm Doppler tim — van tim**, **Siêu âm ổ bụng tổng quát**, **Siêu âm tuyến giáp**, **Xét nghiệm (CBC / Glucose / Test nhanh)**.
   - Cho phép **In Phiếu Kết Quả CLS** (A4 qua `PrintModalPortal`, dùng header cấu hình chung của phòng khám) ở cả màn hình Phòng CLS (`cls/page.tsx`) và màn hình Bác sĩ (`doctor/page.tsx`).

### Non-goals (Không làm trong đợt này)
- Không xóa bảng/cột DB cũ của chuyên khoa Mắt/Kính (`eye_exam_records`, `optical_brands`, `optical_products`, `optical_prescriptions`) hoặc endpoint backend `/optical` — giữ tương thích ngược ở tầng DB để tránh migration phá vỡ dữ liệu lịch sử.
- Không xây dựng bộ tính thang điểm tự động (`CHA₂DS₂-VASc`, `HAS-BLED`, `eGFR`) hay màn hình quản lý/nhắc lịch tái khám tự động (Zalo/SMS) — để sang giai đoạn sau.
- Không thay đổi luồng nghiệp vụ Thu ngân gộp theo bệnh nhân, Tiếp nhận + tạo lượt khám nhanh, hay logic đồng bộ `donthuocquocgia.vn`.

### Anti-goals (Tuyệt đối tránh)
- **Không làm chậm thao tác khám buổi tối:** mọi trường khám tim mạch mở rộng đều tùy chọn (optional); bác sĩ không bị ép nhập nhiều ô mới được lưu hay kê đơn.
- **Không đụng vào nhánh `cliniceyesdrthoai` hoặc DB `cliniceyes_db` (cổng `5433`).**
- **Không phá quy tắc bảo vệ thanh toán CLS (`is_paid = true`) hay quy tắc đơn thuốc chuẩn BYT.**

---

## 3. Các phương án đã cân nhắc (Approaches)

| Phương án | Mô tả | Đánh đổi | Quyết định |
|---|---|---|---|
| **Phương án 1 — Chuyển đổi gọn nhanh** | Chỉ xóa/ẩn UI Mắt, đổi branding Muống Biển và thay mẫu nhập CLS. | Nhanh nhất, không đụng schema; nhưng thiếu cảnh báo độ HA, khám tim mạch có cấu trúc, xem diễn tiến HA–mạch và in phiếu CLS. | Không chọn |
| **Phương án 2 — Trạm khám Nội Tim Mạch thực chiến** | Gồm Phương án 1 + Khối khám Tim mạch (cảnh báo độ HA, NYHA, nguy cơ, khám tim–phổi 1-click), Modal Lịch sử & Diễn tiến Tim mạch kèm "Kê lại đơn cũ", Mẫu CLS Nội Tim Mạch + In Phiếu CLS A4, dọn sạch Kê đơn Nội khoa. | Công sức vừa phải (chỉ thêm 1 cột JSONB `cardiology_exam` trên `visits` + 1 endpoint lịch sử chung), phục vụ đúng nghiệp vụ BS. Bùi Ánh mà vẫn nhanh. | **Đã chọn** |
| **Phương án 3 — Quản lý bệnh mạn tính toàn diện** | Gồm Phương án 2 + thang điểm lâm sàng (`CHA₂DS₂-VASc`, `HAS-BLED`, `eGFR`) + màn hình nhắc lịch tái khám định kỳ. | Khối lượng lớn, thêm nhiều màn hình/bảng mới chưa cấp thiết ở giai đoạn đầu triển khai. | Để giai đoạn sau |

---

## 4. Ràng buộc kỹ thuật (Constraints)

- **Database:** PostgreSQL 16 `his_clinic_db` (cổng `5432`, theo `backend/.env`). Mọi migration mới phải dùng cú pháp an toàn (`ADD COLUMN IF NOT EXISTS`) và không làm mất dữ liệu hiện có.
- **Backend:** NestJS 11 + Prisma 6. Giữ nguyên đường dẫn API cũ `/consultation/patients/:patientId/eye-history` (hoặc alias) để tránh lỗi bất ngờ, đồng thời thêm endpoint chính thức `/consultation/patients/:patientId/clinical-history`.
- **Frontend:** Next.js App Router + Tailwind CSS + Lucide icons + `PrintModalPortal` cho in A4 đơn trang/chuẩn serif. Giữ nguyên hỗ trợ Dark mode và i18n (`vi`/`en`).
- **Tài khoản & Dữ liệu seed:** Đã hoàn tất trên DB `5432` (22 dịch vụ, 478 thuốc, 5 phòng, BS. Bùi Ánh).

---

## 5. Thiết kế chi tiết (Detailed Design)

### 5.1. Backend & Database Schema

1. **Migration Prisma mới (`add_cardiology_exam`):**
   - Thêm 1 cột duy nhất vào bảng `visits`:
     ```sql
     ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "cardiology_exam" JSONB;
     ```
   - Cập nhật `Visit` model trong `backend/prisma/schema.prisma`:
     ```prisma
     cardiologyExam Json? @map("cardiology_exam") @db.JsonB
     ```
2. **Cấu trúc JSON `cardiologyExam` (tất cả trường đều optional):**
   ```ts
   export interface CardiologyExamData {
     nyhaClass?: 'I' | 'II' | 'III' | 'IV' | null;
     rhythm?: 'REGULAR' | 'IRREGULAR' | null; // Nhịp tim đều / Loạn nhịp
     symptoms?: string[]; // ['chest_pain', 'dyspnea', 'palpitations', 'dizziness', 'edema', 'orthopnea']
     riskFactors?: string[]; // ['hypertension', 'diabetes', 'dyslipidemia', 'smoking', 'cad_history', 'stroke_history', 'ckd']
     heartSounds?: string | null; // Tiếng tim (VD: "T1, T2 đều rõ, không âm thổi bệnh lý")
     murmur?: string | null; // Âm thổi tim (VD: "Không" / "Thổi tâm thu 2/6 ổ van 2 lá")
     lungs?: string | null; // Phổi (VD: "Phổi trong, rì rào phế nang êm dịu hai bên, không ran")
     edema?: 'NONE' | 'MILD' | 'MODERATE' | 'SEVERE' | null; // Phù ngoại biên
     peripheralPulse?: string | null; // Mạch ngoại biên (VD: "Bắt rõ đều hai bên")
     cardiovascularHistory?: string | null; // Tiền sử tim mạch & thuốc đang dùng tại nhà
     assessmentSummary?: string | null; // Tóm tắt nhận định tim mạch
   }
   ```
3. **API `PATCH /consultation/visits/:id/clinical`:**
   - Mở rộng `SaveClinicalDto` thêm `cardiologyExam?: CardiologyExamInputDto` (validate `@IsOptional() @IsObject()` hoặc DTO typed đầy đủ — dùng DTO typed cho phép lưu `null` để xóa sạch trường khi cần).
   - `saveClinicalNotes` lưu `cardiologyExam` cùng giao dịch với `vitalSigns`, `chiefComplaint`, `clinicalNotes`, `preliminaryDiagnosis`, `finalIcd10Codes`, `doctorAdvice`, `followUpDate`.
   - `GET /consultation/visits/:id` tự động trả về `cardiologyExam` từ model `Visit`.
4. **API mới `GET /consultation/patients/:patientId/clinical-history`:**
   - Quyền: `DOCTOR`, `CASHIER`, `ADMIN`.
   - Trả về `{ patient, clinic, visits }` (tối đa 20 lượt gần nhất, `status != CANCELLED`, sắp mới nhất trước).
   - Mỗi `visit` bao gồm: `id`, `visitCode`, `createdAt`, `status`, `vitalSigns`, `cardiologyExam`, `chiefComplaint`, `clinicalNotes`, `preliminaryDiagnosis`, `finalIcd10Codes`, `doctorAdvice`, `followUpDate`, `doctor`, `room`, `serviceOrders` (kèm `service` & `result`), và `prescriptions` (kèm đầy đủ `items`: `medicineId`, `nationalDrugCode`, `medicineName`, `unit`, `quantity`, `dosageMorning`, `dosageNoon`, `dosageAfternoon`, `dosageEvening`, `usageInstruction`, `days`, `advice` — đủ dữ liệu để **"Kê lại đơn này"** chính xác 100%).

### 5.2. Màn hình Bác sĩ (`frontend/src/app/doctor/page.tsx`)

Bố cục 2 cột giữ nguyên (trái: hàng đợi bệnh nhân + nút Tiếp nhận nhanh; phải: hồ sơ khám), nhưng sắp xếp lại thanh chức năng gọn thành **3 khối**:

```text
+----------------------------------------------------------------------+
| Header Bệnh nhân: Tên | Tuổi/Giới | SĐT | Dị ứng | [Bệnh án Tim Mạch] |
+----------------------------------------------------------------------+
| [1. Sinh hiệu, Khám Tim Mạch & Chẩn đoán ICD-10] (Mở mặc định)        |
|  - Sinh hiệu: HA Tâm thu/Tâm trương -> Badge phân độ THA tự động      |
|    Nhịp tim (Đều / Loạn nhịp) | SpO2 | Nhiệt độ | Cân nặng/Chiều cao -> BMI |
|  - Khám Tim Mạch (gọn 1 thẻ, có nút "1-click Bình thường"):            |
|    • Triệu chứng (chip chọn nhanh) & Phân độ NYHA (I / II / III / IV) |
|    • Yếu tố nguy cơ tim mạch (THA, ĐTĐ, RLLM, Hút thuốc, BMV...)      |
|    • Khám Tim – Phổi – Phù – Mạch ngoại biên & Tiền sử đang dùng thuốc |
|  - Lý do khám, Diễn tiến lâm sàng, Chẩn đoán sơ bộ & Chọn mã ICD-10   |
|  - Dặn dò & Ngày hẹn tái khám  |  [Lưu bệnh án (Ctrl+S)]              |
+----------------------------------------------------------------------+
| [2. Chỉ định Cận Lâm Sàng (CLS) & Kết quả]                             |
|  - Chọn dịch vụ CLS Muống Biển (ECG, Siêu âm tim/bụng/giáp, XN, TT)   |
|  - Danh sách chỉ định, trạng thái thu phí/kết quả + nút [In KQ CLS]   |
+----------------------------------------------------------------------+
| [3. Kê đơn Thuốc Nội khoa & Liên thông BYT (OP004_BYT)] (Phím tắt F4) |
|  - Không có chọn Mắt phải/trái; bộ lọc & mẫu dặn dò Nội Tim Mạch      |
|  - Hỗ trợ nhận đơn cũ từ nút "Kê lại đơn này" trong Lịch sử Tim mạch  |
+----------------------------------------------------------------------+
```

**Quy tắc phân độ Huyết áp tự động (hiển thị badge màu trực quan ngay cạnh ô HA):**
- **Bệnh nhi (`< 16 tuổi`, tính từ `dob`):** không áp dụng bảng phân độ người lớn ESC/VNHA (chỉ hiển thị chỉ số HA thô, tránh cảnh báo sai trên phòng khám Nhi `PK-NHI-01`).
- **Người lớn (`≥ 16 tuổi`), kiểm tra theo thứ tự ưu tiên:**
  1. `Tâm thu ≥ 180` hoặc `Tâm trương ≥ 110`: **THA Độ 3 / Cơn THA** (đỏ nổi bật, đổi tone viền Khối 1 sang `rose`)
  2. `Tâm thu 160–179` hoặc `Tâm trương 100–109`: **THA Độ 2** (cam)
  3. `Tâm thu 140–159` hoặc `Tâm trương 90–99`: **THA Độ 1** (hổ phách) — *(kiểm tra nhóm THA trước để THA tâm thu đơn độc ở người cao tuổi như `160/55` vẫn phân độ đúng là THA Độ 2, không bị nhận nhầm là hạ HA)*
  4. `Tâm thu < 90` hoặc (`Tâm thu < 120` và `Tâm trương < 60`): **Hạ huyết áp** (đỏ nổi bật, đổi tone viền Khối 1 sang `rose`)
  5. `Tâm thu 130–139` hoặc `Tâm trương 85–89`: **Bình thường cao / Tiền THA** (vàng nhạt)
  6. `Tâm thu 120–129` hoặc `Tâm trương 80–84`: **Bình thường** (xanh lá)
  7. Còn lại (`90 ≤ Tâm thu < 120` và `60 ≤ Tâm trương < 80`): **Tối ưu** (xanh lá)

### 5.3. Modal Bệnh án & Diễn tiến Tim Mạch (`PatientCardiologyHistoryModal`)

- Mở từ nút **"Bệnh án Tim Mạch"** trên header bệnh nhân ở `doctor/page.tsx`.
- Gọi `GET /consultation/patients/:patientId/clinical-history`.
- Gồm 2 phần trực quan:
  1. **Bảng tóm tắt diễn tiến sinh hiệu** (tối đa 10 lần khám gần nhất có sinh hiệu): Ngày khám | Huyết áp + badge độ THA | Nhịp tim (đều/loạn) | SpO₂ | Cân nặng / BMI | NYHA — giúp BS. Bùi Ánh nhìn ngay xu hướng đáp ứng thuốc hạ áp qua các đợt tái khám.
  2. **Danh sách chi tiết từng lượt khám (mở/thu gọn):** Chẩn đoán ICD-10, tóm tắt khám tim mạch, kết quả CLS (có nút in lại nếu có KQ), và đơn thuốc cũ có nút **"Kê lại đơn này"** (truyền danh sách thuốc vào `PrescriptionPanel`, tự khớp với danh mục thuốc hiện hành `medicines` theo `medicineId`, cảnh báo nếu thuốc cũ đã ngừng hoạt động/hết tồn kho, và mở Khối 3 để bác sĩ rà soát trước khi bấm lưu).

### 5.4. Phòng CLS Nội Tim Mạch (`cls/page.tsx`) & In Phiếu Kết Quả (`ClsResultPrintModal`)

- Thay `EYE_CLS_TEMPLATES` trong `cls/page.tsx` bằng `CARDIO_CLS_TEMPLATES` gồm 5 mẫu:
  1. **Điện tim (ECG 12 chuyển đạo):** Nhịp xoang đều, tần số ~75 l/p, trục trung gian, PR/QRS/QTc bình thường, không biến đổi ST-T bệnh lý.
  2. **Siêu âm Doppler tim — van tim:** Các buồng tim không giãn, chức năng tâm thu thất trái bảo tồn (`EF: 62%`), không rối loạn vận động vùng, các van tim thanh mảnh, `PAPs: 24 mmHg`, không tràn dịch màng tim.
  3. **Siêu âm ổ bụng tổng quát:** Gan, mật, tụy, lách, 2 thận, bàng quang trong giới hạn bình thường, không dịch tự do ổ bụng.
  4. **Siêu âm tuyến giáp:** Hai thùy tuyến giáp kích thước và hồi âm đồng nhất, không nhân, không hạch cổ bất thường.
  5. **Xét nghiệm (CBC / Glucose / Test nhanh):** Mẫu chỉ số `WBC / RBC / HGB / PLT / Glucose máu` dễ sửa nhanh.
- Thêm component `ClsResultPrintModal` (dùng chung `PrintModalPortal` và `resolvePrintFormTemplates` từ cấu hình header Muống Biển):
  - Hiển thị đầu trang phòng khám, tiêu đề **"PHIẾU KẾT QUẢ CẬN LÂM SÀNG"**, thông tin hành chính bệnh nhân, tên dịch vụ & bác sĩ chỉ định, chỉ định lâm sàng, bảng chỉ số chi tiết (`resultData`), kết luận (`resultSummary`, nổi bật nếu `isAbnormal`), ngày giờ & chữ ký bác sĩ thực hiện.
  - Gắn nút **"In kết quả"** trên các chỉ định `COMPLETED` tại cả `cls/page.tsx` và Khối 2 của `doctor/page.tsx`.

### 5.5. Dọn sạch Kê đơn, Branding, Điều hướng & Admin

- **`PrescriptionPanel.tsx`, `prescription-builder.ts` & `PrescriptionPrintModal.tsx`:**
  - Gỡ giao diện chọn Mắt phải/trái (`eyeSide`) khỏi thanh nhập thuốc, bảng thuốc đã kê và mẫu in `OP004_BYT`.
  - Đổi `CATEGORY_FILTERS` sang: `Tất cả`, `Thuốc uống`, `Tiêm / Truyền`, `Kháng sinh`.
  - Đổi `EYE_RX_ADVICE_CHIPS` → `CARDIO_RX_ADVICE_CHIPS` và `QUICK_ITEM_NOTES` sang mẫu Nội Tim Mạch.
  - Gỡ 3 toa mẫu nhãn khoa cứng (`DEFAULT_OPHTHALMIC_TEMPLATES` trong `prescription-builder.ts`) và đổi khóa `localStorage` từ `cliniceyes_rx_templates_v1` sang `muongbien_rx_templates_v1` để tab **"Toa mẫu"** khởi đầu sạch sẽ (không tự bịa liều thuốc khi chưa có phác đồ bác sĩ duyệt; BS. Bùi Ánh có thể tự lưu toa mẫu thực tế từ bất kỳ đơn nào).
  - Tab `Lịch sử` trong `PrescriptionPanel` chuyển sang gọi `/consultation/patients/:id/clinical-history` và hỗ trợ nút **"Kê lại đơn này"**.
- **Điều hướng, Logo & Branding:**
  - `clinic-defaults.ts`, `i18n.ts` (`vi` & `en`), `layout.tsx`, `page.tsx`, `login/page.tsx`: cập nhật sang **Phòng khám Nội Tổng Hợp Muống Biển — BS. Bùi Ánh**, bỏ chữ Mắt/Khúc xạ/Kính thuốc.
  - Xóa ảnh logo con mắt của BS. Thoại (`frontend/public/clinic-logo.jpg`), thay bằng component badge `ClinicLogo` dùng chung (`HeartPulse` + `PK NỘI / MUỐNG BIỂN`, vẫn ưu tiên hiển thị ảnh nếu Admin upload `logoUrl` riêng trong cấu hình mẫu in) và favicon SVG trung tính cho Nội Tim Mạch; cập nhật `DEFAULT_PRINT_FORM_TEMPLATES.header.logoUrl` thành `''`.
  - `AppShell.tsx`: bỏ mục `optical` khỏi `NAV_ITEMS` (giữ 7 phân hệ: Tiếp nhận, Bác sĩ khám Nội Tim Mạch, CLS, Thu ngân, Nhà thuốc, Báo cáo, Quản trị).
  - `admin/page.tsx` & `PrintFormTemplatesTab.tsx`: bỏ tab `optical` (Master Data Kính) và bỏ tab cấu hình mẫu `ophthalmology` (`OP002_BYT`).
  - `cashier/page.tsx`: gỡ phần thu tiền/lọc nhanh đơn kính khỏi UI mặc định (vẫn hiển thị bình thường nếu lịch sử hóa đơn có bản ghi cũ).

---

## 6. Quyết định kiến trúc đã chốt & Phần để lại cho người triển khai

### Quyết định đã chốt (do kiến trúc sư đề xuất theo Phương án 2)
- Lưu dữ liệu khám tim mạch trong cột `visits.cardiology_exam` (`JSONB`) thay vì tạo bảng tách rời, để mọi thao tác đọc/lưu nằm gọn trong `PATCH /consultation/visits/:id/clinical` và dễ mở rộng.
- Phân độ huyết áp áp dụng chuẩn ESC/VNHA cho bệnh nhân `≥ 16 tuổi`, bổ sung mức đỏ **"Hạ huyết áp"** (`< 90` tâm thu hoặc `< 120/60`) sau khi đã xét các mức THA (tránh nhận nhầm THA tâm thu đơn độc ở người lớn tuổi), và không hiện badge ESC người lớn với bệnh nhi `< 16 tuổi`.
- Xóa logo mắt cũ (`clinic-logo.jpg`) và dùng component badge `ClinicLogo` (`HeartPulse` + `PK NỘI / MUỐNG BIỂN`) + SVG favicon; khi có file logo chính thức của Muống Biển chỉ cần upload trong Admin hoặc thay asset.
- Xóa 3 toa mẫu nhãn khoa mặc định và tách key `localStorage` (`muongbien_rx_templates_v1`) để tab **"Toa mẫu"** khởi đầu sạch sẽ, BS. Bùi Ánh tự lưu phác đồ thực tế (không tự bịa liều thuốc).
- Nút **"Kê lại đơn này"** luôn nạp thuốc vào bản nháp (draft) của `PrescriptionPanel` để bác sĩ xem/chỉnh liều trước khi ký, **không** tự động gửi đơn ngay lập tức (an toàn kê đơn).
- Không xóa bảng/route backend `/optical` trong DB để đảm bảo không lỗi tương thích ngược.

### Để lại cho người triển khai (Implementation details)
- Chi tiết styling Tailwind, responsive grid, phím tắt phụ và thứ tự sắp xếp các chip triệu chứng/nguy cơ trong `CardiologyExamPanel`.
- Phân tách helper thuần (ví dụ `frontend/src/lib/cardiology.ts`) để viết unit test cho logic phân độ huyết áp & chuẩn hóa `cardiologyExam`.
- Cập nhật hoặc bổ sung unit test backend cho `saveClinicalNotes` (với `cardiologyExam`) và `getPatientClinicalHistory`.
