# Cardiology & Internal Medicine Redesign Implementation Plan

> **For agentic workers:** Execute task-by-task following TDD and verification-before-completion. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign branch `cliniceyesdranh` from Ophthalmology (Dr. Thoại) into a specialized Internal Medicine & Cardiology HIS for Phòng khám Nội Tổng Hợp Muống Biển (BS. Bùi Ánh).

**Architecture:** Add a single optional JSONB column `visits.cardiology_exam` and a `GET /consultation/patients/:patientId/clinical-history` endpoint on the NestJS/Prisma backend, then replace all Ophthalmology/Optical UI surfaces on the Next.js frontend with a 3-section Cardiology Doctor Workstation, Blood Pressure auto-grading helper, Cardiology Trend History modal with 1-click Rx reuse, Cardiology CLS templates with A4 CLS printouts, and Muống Biển branding.

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16 (`localhost:5432/his_clinic_db`), Jest, Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Lucide React.

**Spec:** `docs/superpowers/specs/2026-12-12-cardiology-redesign-design.md`

## Global Constraints

- Only modify branch `cliniceyesdranh` and PostgreSQL `localhost:5432/his_clinic_db`. Never modify `cliniceyesdrthoai` or `localhost:5433/cliniceyes_db`.
- Never drop existing ophthalmology/optical database tables or backend `/optical` routes (backward compatibility).
- Every `cardiologyExam` field is optional; saving clinical notes or prescribing must never be blocked by blank cardiology fields.
- Adult ESC/VNHA BP grading applies only when patient age `>= 16` years; hypotension (`< 90` systolic or `< 120/60`) must never render green "Tối ưu" and must never override isolated systolic hypertension (`>= 140` systolic).
- "Kê lại đơn này" must always load into `PrescriptionPanel` draft state (never auto-submit).
- Remove `frontend/public/clinic-logo.jpg` (Dr. Thoại eye graphic) and use a reusable `ClinicLogo` badge (`HeartPulse` + `PK NỘI / MUỐNG BIỂN`) + neutral SVG favicon, while preserving custom `logoUrl` override from Admin print templates.
- Remove hardcoded `DEFAULT_OPHTHALMIC_TEMPLATES` and migrate `localStorage` key to `muongbien_rx_templates_v1`.

## Review Focus

- Isolated systolic hypertension (`160/55 mmHg`) must classify as **THA Độ 2**, NOT **Hạ huyết áp**.
- Hypotensive patient (`85/55 mmHg` or `110/55 mmHg`) must classify as **Hạ huyết áp** (red alert), NOT green **Tối ưu**.
- Pediatric patient (`< 16` years, e.g. 5 years old with `95/60 mmHg`) must suppress adult ESC/VNHA grading badge.
- "Kê lại đơn này" when a historical medicine is inactive or missing from current `medicines` must load matching active medicines cleanly and report skipped unavailable items without crashing.
- `PATCH /consultation/visits/:id/clinical` with `cardiologyExam: null` or partial `cardiologyExam` must persist cleanly without clobbering `vitalSigns` or `finalIcd10Codes`.

---

### Task 1: Backend Schema, Migration & Consultation Cardiology API

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Create: `backend/prisma/migrations/20261212120000_add_cardiology_exam/migration.sql`
- Modify: `backend/src/modules/consultation/dto/consultation.dto.ts`
- Modify: `backend/src/modules/consultation/consultation.service.ts`
- Modify: `backend/src/modules/consultation/consultation.controller.ts`
- Create: `backend/src/modules/consultation/consultation.service.spec.ts`

**Interfaces:**
- Produces:
  - `Visit.cardiologyExam?: Record<string, unknown> | null`
  - `PATCH /consultation/visits/:id/clinical` accepting `cardiologyExam?: CardiologyExamInputDto | null`
  - `GET /consultation/patients/:patientId/clinical-history` returning `{ patient, clinic, visits }` where each visit includes `vitalSigns`, `cardiologyExam`, `finalIcd10Codes`, `chiefComplaint`, `clinicalNotes`, `preliminaryDiagnosis`, `doctorAdvice`, `followUpDate`, `doctor`, `room`, `serviceOrders` (with `service` & `result`), and `prescriptions` (with full `items` including `medicineId`, dosages, `usageInstruction`, `days`, `advice`).

- [ ] **Step 1:** Add `cardiologyExam Json? @map("cardiology_exam") @db.JsonB` to `Visit` in `backend/prisma/schema.prisma` and create idempotent migration `backend/prisma/migrations/20261212120000_add_cardiology_exam/migration.sql`.
- [ ] **Step 2:** Apply migration to `his_clinic_db` (port 5432) and run `npm run prisma:generate`.
- [ ] **Step 3:** Add `CardiologyExamInputDto` to `consultation.dto.ts`, wire `cardiologyExam` persistence in `saveClinicalNotes`, and add `getPatientClinicalHistory(patientId)` + controller route `GET /consultation/patients/:patientId/clinical-history`.
- [ ] **Step 4:** Write unit tests in `consultation.service.spec.ts` covering `saveClinicalNotes` (partial/null `cardiologyExam`, BMI calculation, non-clobbering) and `getPatientClinicalHistory` (shape + full Rx items + serviceOrders/results).
- [ ] **Step 5:** Run `npm test` and `npm run build` in `backend`; confirm PASS.

---

### Task 2: Shared Cardiology Domain Helper & Frontend Types

**Files:**
- Create: `frontend/src/lib/cardiology.ts`
- Create: `frontend/src/lib/cardiology.test.mjs` (or `.test.ts` runnable via `node --test`)
- Modify: `frontend/src/types/his.types.ts`

**Interfaces:**
- Produces:
  - `CardiologyExamData`, `NyhaClass`, `HeartRhythm`, `EdemaLevel` types in `his.types.ts`
  - `classifyBloodPressure(systolic, diastolic, ageYears?) -> BpClassification | null`
  - `createEmptyCardiologyExam()`, `createNormalCardiologyExam()`, `hasCardiologyExamData(exam)`
  - `CARDIOLOGY_SYMPTOMS`, `CARDIOLOGY_RISK_FACTORS`, `NYHA_OPTIONS`, `EDEMA_OPTIONS`

- [ ] **Step 1:** Add `CardiologyExamData` and `cardiologyExam?: CardiologyExamData | null` to `his.types.ts`.
- [ ] **Step 2:** Implement `frontend/src/lib/cardiology.ts` with exact ESC/VNHA + hypotension + pediatric `< 16` rules and clinical presets.
- [ ] **Step 3:** Write unit tests covering all 7 adult BP tiers, isolated systolic HTN (`160/55`), hypotension (`85/55`, `110/55`), pediatric suppression (`ageYears = 5`), and normal preset helpers; run with `node --test` and confirm PASS.

---

### Task 3: Branding, Logo, Favicon, Navigation & Admin/Cashier Cleanup

**Files:**
- Delete: `frontend/public/clinic-logo.jpg`
- Create: `frontend/public/clinic-icon.svg`
- Create: `frontend/src/components/ui/ClinicLogo.tsx`
- Modify: `frontend/src/components/ui/index.ts`
- Modify: `frontend/src/lib/clinic-defaults.ts`
- Modify: `frontend/src/lib/i18n.ts`
- Modify: `frontend/src/lib/print-form-templates.ts`
- Modify: `frontend/src/app/layout.tsx`
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/src/app/login/page.tsx`
- Modify: `frontend/src/components/layout/AppShell.tsx`
- Modify: `frontend/src/components/admin/PrintFormTemplatesTab.tsx`
- Modify: `frontend/src/components/billing/InvoicePrintModal.tsx`
- Modify: `frontend/src/app/admin/page.tsx`
- Modify: `frontend/src/app/cashier/page.tsx`

- [ ] **Step 1:** Remove `frontend/public/clinic-logo.jpg`, add `frontend/public/clinic-icon.svg`, and create `ClinicLogo` component (shows custom `logoUrl` when provided, otherwise clean `HeartPulse` + `PK NỘI / MUỐNG BIỂN` badge).
- [ ] **Step 2:** Update `clinic-defaults.ts`, `i18n.ts` (`vi` and `en`), `print-form-templates.ts`, `layout.tsx`, `page.tsx`, `login/page.tsx`, and `AppShell.tsx` (remove `/optical` nav item & eye copy).
- [ ] **Step 3:** Update `admin/page.tsx` (remove `optical` tab), `PrintFormTemplatesTab.tsx` (remove `ophthalmology` tab & use `ClinicLogo`), `InvoicePrintModal.tsx` (safe logo fallback), and `cashier/page.tsx` (remove optical payment queue/filter UI while keeping backward-compatible history display).

---

### Task 4: Cardiology Exam Panel & Patient Clinical History Trend Modal

**Files:**
- Create: `frontend/src/components/doctor/CardiologyExamPanel.tsx`
- Create: `frontend/src/components/doctor/PatientCardiologyHistoryModal.tsx`

**Interfaces:**
- Consumes: `CardiologyExamData`, `classifyBloodPressure`, `createNormalCardiologyExam` from Task 2; `GET /consultation/patients/:patientId/clinical-history` from Task 1.
- Produces:
  - `<CardiologyExamPanel value onChange disabled />`
  - `<PatientCardiologyHistoryModal patientId open onClose onReusePrescription onPrintClsOrder />`

- [ ] **Step 1:** Build `CardiologyExamPanel.tsx` with 1-click "Điền khám Tim–Phổi bình thường", NYHA I–IV selector, Rhythm toggle (`Đều` / `Loạn nhịp`), Symptom & Risk Factor chips, Heart sounds/Murmur/Lungs/Edema/Peripheral pulse inputs, and Cardiovascular medication history.
- [ ] **Step 2:** Build `PatientCardiologyHistoryModal.tsx` displaying BP/Pulse/SpO2/BMI/NYHA trend table across visits, expandable visit details (ICD-10, cardiology summary, CLS results with Print button, and past prescriptions with "Kê lại đơn này" callback).

---

### Task 5: Cardiology CLS Templates & A4 CLS Result Print Modal

**Files:**
- Create: `frontend/src/components/cls/ClsResultPrintModal.tsx`
- Modify: `frontend/src/app/cls/page.tsx`

**Interfaces:**
- Produces:
  - `<ClsResultPrintModal data open onClose />` using `PrintModalPortal` and `resolvePrintFormTemplates`

- [ ] **Step 1:** Build `ClsResultPrintModal.tsx` rendering A4 printable "PHIẾU KẾT QUẢ CẬN LÂM SÀNG" with clinic header, patient info, service name, clinical indication, structured `resultData` table, highlighted conclusion (`resultSummary`), and performer signature block.
- [ ] **Step 2:** Update `cls/page.tsx` to replace `EYE_CLS_TEMPLATES` with 5 Muống Biển Cardiology/Internal Medicine templates (ECG 12 chuyển đạo, Siêu âm Doppler tim, Siêu âm ổ bụng, Siêu âm tuyến giáp, Xét nghiệm CBC/Glucose) and wire "In kết quả" button on completed orders.

---

### Task 6: Internal Medicine Prescription Cleanup & Doctor Workstation Redesign

**Files:**
- Modify: `frontend/src/lib/prescription-builder.ts`
- Modify: `frontend/src/components/doctor/PrescriptionPanel.tsx`
- Modify: `frontend/src/components/doctor/PrescriptionPrintModal.tsx`
- Modify: `frontend/src/app/doctor/page.tsx`

**Interfaces:**
- Consumes: `CardiologyExamPanel`, `PatientCardiologyHistoryModal` (Task 4), `ClsResultPrintModal` (Task 5), `classifyBloodPressure` (Task 2).

- [ ] **Step 1:** Clean `prescription-builder.ts`: remove `DEFAULT_OPHTHALMIC_TEMPLATES`, migrate `TEMPLATES_STORAGE_KEY` to `muongbien_rx_templates_v1`, default route to `Uống`, remove eye-drop assumption defaults.
- [ ] **Step 2:** Clean `PrescriptionPanel.tsx` & `PrescriptionPrintModal.tsx`: remove `eyeSide` UI/print column, replace `CATEGORY_FILTERS`, `CARDIO_RX_ADVICE_CHIPS`, `QUICK_ITEM_NOTES`, switch history tab to `/consultation/patients/:id/clinical-history`, and add `reusePrescriptionRequest` prop so "Kê lại đơn này" from history modal or history tab loads active medicines into draft and notifies skipped/unavailable drugs.
- [ ] **Step 3:** Redesign `doctor/page.tsx` into 3 clean collapsible sections:
  1. **Sinh hiệu, Khám Tim Mạch & Chẩn đoán ICD-10** (open by default, BP badge + `CardiologyExamPanel` + ICD-10)
  2. **Chỉ định Cận Lâm Sàng (CLS) & Kết quả** (Cardiology CLS subtitle + "In KQ CLS" button opening `ClsResultPrintModal`)
  3. **Kê đơn Thuốc Nội khoa & Liên thông BYT (`OP004_BYT`)**
  Replace "Bệnh án mắt cũ" button with "Bệnh án Tim Mạch" opening `PatientCardiologyHistoryModal`, and wire "Kê lại đơn này" to load into Section 3 and expand it.

---

### Task 7: Full Verification & Sanity Checks

- [ ] **Step 1:** Run `npm test` and `npm run build` in `backend`.
- [ ] **Step 2:** Run `node --test frontend/src/lib/cardiology.test.mjs`, `npx tsc --noEmit`, and `npm run build` in `frontend`.
- [ ] **Step 3:** Verify `his_clinic_db` (port 5432) has `cardiology_exam` column and intact Muống Biển catalogs, and verify `cliniceyes_db` (port 5433) is untouched.
