-- =============================================================================
-- HIS PHÒNG KHÁM NGOẠI TRÚ (OUTPATIENT CLINIC HIS - VIETNAM)
-- Initial PostgreSQL Migration (20261119000000_init)
-- Includes: Enums, Core Tables, Foreign Keys, B-Tree & GIN Indexes, DB CHECK Guards
-- =============================================================================

-- Enable extensions for UUID generation & fast sub-1s fuzzy search
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- =============================================================================
-- ENUMS
-- =============================================================================

CREATE TYPE "UserRole" AS ENUM ('RECEPTIONIST', 'DOCTOR', 'CASHIER', 'ADMIN');
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');
CREATE TYPE "RoomType" AS ENUM ('CONSULTATION', 'LAB', 'IMAGING', 'PROCEDURE', 'PHARMACY', 'CASHIER');
CREATE TYPE "VisitStatus" AS ENUM (
    'WAITING_PAYMENT_EXAM',
    'WAITING_FOR_DOCTOR',
    'IN_CONSULTATION',
    'WAITING_FOR_CLS',
    'COMPLETED',
    'CANCELLED'
);
CREATE TYPE "ServiceCategory" AS ENUM ('EXAMINATION', 'LAB', 'IMAGING', 'PROCEDURE', 'OTHER');
CREATE TYPE "ServiceOrderStatus" AS ENUM ('ORDERED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "DrugType" AS ENUM ('NORMAL', 'ANTIBIOTIC', 'PSYCHOTROPIC', 'NARCOTIC');
CREATE TYPE "PrescriptionType" AS ENUM ('c', 'h', 'n');
CREATE TYPE "PrescriptionStatus" AS ENUM ('ACTIVE', 'CANCELLED', 'REPLACED');
CREATE TYPE "NationalSyncAction" AS ENUM ('SUBMIT', 'CANCEL');
CREATE TYPE "NationalSyncStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED');
CREATE TYPE "InvoiceType" AS ENUM ('EXAMINATION', 'CLS', 'MEDICINE', 'COMBINED');
CREATE TYPE "InvoiceItemType" AS ENUM ('EXAMINATION', 'CLS_SERVICE', 'MEDICINE');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'VIETQR', 'CARD', 'BANK_TRANSFER');
CREATE TYPE "InvoiceStatus" AS ENUM ('PENDING', 'PAID', 'VOID_PENDING_APPROVAL', 'VOIDED', 'REFUNDED');

-- =============================================================================
-- TABLES
-- =============================================================================

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "username" VARCHAR(60) NOT NULL,
    "email" VARCHAR(150),
    "password_hash" TEXT NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(20),
    "role" "UserRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "clinic_configs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ma_cskcb" VARCHAR(5) NOT NULL,
    "clinic_name" VARCHAR(255) NOT NULL,
    "address" TEXT NOT NULL,
    "phone" VARCHAR(20),
    "tax_code" VARCHAR(30),
    "representative_name" VARCHAR(150),
    "api_endpoint" VARCHAR(255) NOT NULL DEFAULT 'https://donthuocquocgia.vn/api/v1',
    "clinic_token" TEXT NOT NULL,
    "require_exam_payment_before_consult" BOOLEAN NOT NULL DEFAULT true,
    "vietqr_bank_bin" VARCHAR(20),
    "vietqr_account_no" VARCHAR(50),
    "vietqr_account_name" VARCHAR(150),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "clinic_configs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_clinic_ma_cskcb_format" CHECK ("ma_cskcb" ~ '^[A-Za-z0-9]{5}$')
);

CREATE TABLE "rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "department" VARCHAR(100) NOT NULL,
    "room_type" "RoomType" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "doctors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "full_name" VARCHAR(150) NOT NULL,
    "specialty" VARCHAR(150),
    "license_number" VARCHAR(50),
    "ma_lien_thong_bac_si" VARCHAR(50) NOT NULL,
    "doctor_token" TEXT NOT NULL,
    "digital_signature_cert" TEXT,
    "default_room_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "doctors_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "icd10_catalog" (
    "code" VARCHAR(20) NOT NULL,
    "name_vi" TEXT NOT NULL,
    "name_en" TEXT,
    "chapter" VARCHAR(150),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "icd10_catalog_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "patients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "patient_code" VARCHAR(20) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "dob" DATE NOT NULL,
    "gender" "Gender" NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "cccd" VARCHAR(20),
    "health_insurance_no" VARCHAR(20),
    "address" TEXT,
    "weight_kg" DECIMAL(5, 2),
    "allergies" TEXT,
    "default_guardian_info" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "visits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "visit_code" VARCHAR(30) NOT NULL,
    "queue_number" INTEGER NOT NULL,
    "queue_date" DATE NOT NULL,
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID,
    "room_id" UUID NOT NULL,
    "receptionist_id" UUID,
    "status" "VisitStatus" NOT NULL DEFAULT 'WAITING_PAYMENT_EXAM',
    "is_exam_paid" BOOLEAN NOT NULL DEFAULT false,
    "vital_signs" JSONB,
    "chief_complaint" TEXT,
    "clinical_notes" TEXT,
    "preliminary_diagnosis" TEXT,
    "final_icd10_codes" JSONB,
    "doctor_advice" TEXT,
    "follow_up_date" DATE,
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "visits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "services" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(50) NOT NULL,
    "national_service_code" VARCHAR(50),
    "name" VARCHAR(255) NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "unit" VARCHAR(50) NOT NULL DEFAULT 'Lần',
    "unit_price" DECIMAL(12, 2) NOT NULL,
    "default_room_id" UUID,
    "reference_range" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "services_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_service_price_non_negative" CHECK ("unit_price" >= 0)
);

CREATE TABLE "service_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_code" VARCHAR(30) NOT NULL,
    "visit_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "ordered_by_id" UUID NOT NULL,
    "assigned_room_id" UUID,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(12, 2) NOT NULL,
    "total_price" DECIMAL(12, 2) NOT NULL,
    "clinical_indication" TEXT,
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "paid_at" TIMESTAMPTZ(6),
    "status" "ServiceOrderStatus" NOT NULL DEFAULT 'ORDERED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "service_orders_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_service_order_quantity_positive" CHECK ("quantity" > 0),
    -- STRICT BUSINESS RULE: Không cho phép thực hiện hoặc trả kết quả CLS khi chưa thanh toán
    CONSTRAINT "chk_service_order_paid_before_execution"
        CHECK ("status" NOT IN ('IN_PROGRESS', 'COMPLETED') OR "is_paid" = true)
);

CREATE TABLE "service_results" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "service_order_id" UUID NOT NULL,
    "performed_by_id" UUID NOT NULL,
    "result_summary" TEXT NOT NULL,
    "result_data" JSONB,
    "attachments" JSONB,
    "is_abnormal" BOOLEAN NOT NULL DEFAULT false,
    "performed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "service_results_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "medicines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "internal_code" VARCHAR(50) NOT NULL,
    "national_drug_code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "active_ingredient" VARCHAR(255) NOT NULL,
    "concentration" VARCHAR(100),
    "dosage_form" VARCHAR(100),
    "route" VARCHAR(100),
    "unit" VARCHAR(50) NOT NULL,
    "drug_type" "DrugType" NOT NULL DEFAULT 'NORMAL',
    "unit_price" DECIMAL(12, 2) NOT NULL,
    "stock_quantity" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "medicines_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_medicine_national_code_not_blank" CHECK (length(trim("national_drug_code")) > 0),
    CONSTRAINT "chk_medicine_price_non_negative" CHECK ("unit_price" >= 0)
);

CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "visit_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "national_prescription_code" VARCHAR(14) NOT NULL,
    "prescription_type" "PrescriptionType" NOT NULL DEFAULT 'c',
    "icd10_codes" JSONB NOT NULL,
    "guardian_info" JSONB,
    "patient_weight_kg" DECIMAL(5, 2),
    "treatment_days" INTEGER,
    "advice" TEXT,
    "follow_up_date" DATE,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "sync_status" "NationalSyncStatus" NOT NULL DEFAULT 'PENDING',
    "is_paid" BOOLEAN NOT NULL DEFAULT false,
    "is_dispensed" BOOLEAN NOT NULL DEFAULT false,
    "replaced_by_id" UUID,
    "cancel_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id"),
    -- Chuẩn 14 ký tự BYT: [5 ký tự CSKCB][7 ký tự ngẫu nhiên/tuần tự]-[Loại đơn c/h/n]
    CONSTRAINT "chk_national_prescription_code_14"
        CHECK ("national_prescription_code" ~ '^[A-Za-z0-9]{12}-[chn]$'),
    -- Bắt buộc phải có ít nhất 1 mã bệnh ICD-10 trong JSONB array
    CONSTRAINT "chk_prescription_icd10_non_empty"
        CHECK (jsonb_typeof("icd10_codes") = 'array' AND jsonb_array_length("icd10_codes") > 0)
);

CREATE TABLE "prescription_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "prescription_id" UUID NOT NULL,
    "medicine_id" UUID NOT NULL,
    "national_drug_code" VARCHAR(100) NOT NULL,
    "medicine_name" VARCHAR(255) NOT NULL,
    "unit" VARCHAR(50) NOT NULL,
    "quantity" DECIMAL(10, 2) NOT NULL,
    "unit_price" DECIMAL(12, 2) NOT NULL,
    "total_price" DECIMAL(12, 2) NOT NULL,
    "dosage_morning" VARCHAR(30),
    "dosage_noon" VARCHAR(30),
    "dosage_afternoon" VARCHAR(30),
    "dosage_evening" VARCHAR(30),
    "usage_instruction" TEXT NOT NULL,
    "days" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "prescription_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_prescription_item_quantity_positive" CHECK ("quantity" > 0),
    CONSTRAINT "chk_prescription_item_drug_code_not_blank" CHECK (length(trim("national_drug_code")) > 0)
);

CREATE TABLE "national_sync_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "prescription_id" UUID NOT NULL,
    "action" "NationalSyncAction" NOT NULL DEFAULT 'SUBMIT',
    "sync_status" "NationalSyncStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "http_status" INTEGER,
    "request_payload" JSONB NOT NULL,
    "response_payload" JSONB,
    "error_message" TEXT,
    "last_synced_at" TIMESTAMPTZ(6),
    "next_retry_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "national_sync_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_code" VARCHAR(30) NOT NULL,
    "visit_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "cashier_id" UUID NOT NULL,
    "invoice_type" "InvoiceType" NOT NULL,
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "subtotal_amount" DECIMAL(12, 2) NOT NULL,
    "discount_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12, 2) NOT NULL,
    "paid_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
    "vietqr_transaction_ref" VARCHAR(100),
    "vietqr_payload" JSONB,
    "paid_at" TIMESTAMPTZ(6),
    "void_reason" TEXT,
    "void_requested_by_id" UUID,
    "void_approved_by_id" UUID,
    "void_approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chk_invoice_amounts_non_negative"
        CHECK ("subtotal_amount" >= 0 AND "discount_amount" >= 0 AND "total_amount" >= 0 AND "paid_amount" >= 0),
    -- STRICT BUSINESS RULE: Phiếu thu ở trạng thái VOIDED phải có người duyệt (ADMIN)
    CONSTRAINT "chk_invoice_void_requires_approver"
        CHECK ("status" <> 'VOIDED' OR "void_approved_by_id" IS NOT NULL)
);

CREATE TABLE "invoice_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoice_id" UUID NOT NULL,
    "item_type" "InvoiceItemType" NOT NULL,
    "service_order_id" UUID,
    "prescription_id" UUID,
    "description" VARCHAR(255) NOT NULL,
    "quantity" DECIMAL(10, 2) NOT NULL,
    "unit_price" DECIMAL(12, 2) NOT NULL,
    "total_price" DECIMAL(12, 2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" VARCHAR(100) NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- =============================================================================
-- UNIQUE CONSTRAINTS & PERFORMANCE INDEXES
-- =============================================================================

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");

CREATE UNIQUE INDEX "clinic_configs_ma_cskcb_key" ON "clinic_configs"("ma_cskcb");

CREATE UNIQUE INDEX "rooms_code_key" ON "rooms"("code");
CREATE INDEX "rooms_room_type_is_active_idx" ON "rooms"("room_type", "is_active");

CREATE UNIQUE INDEX "doctors_user_id_key" ON "doctors"("user_id");
CREATE UNIQUE INDEX "doctors_ma_lien_thong_bac_si_key" ON "doctors"("ma_lien_thong_bac_si");
CREATE INDEX "doctors_is_active_idx" ON "doctors"("is_active");

CREATE INDEX "icd10_catalog_is_active_idx" ON "icd10_catalog"("is_active");
CREATE INDEX "icd10_catalog_name_vi_trgm_idx" ON "icd10_catalog" USING GIN ("name_vi" gin_trgm_ops);

CREATE UNIQUE INDEX "patients_patient_code_key" ON "patients"("patient_code");
CREATE INDEX "patients_phone_idx" ON "patients"("phone");
CREATE INDEX "patients_cccd_idx" ON "patients"("cccd");
CREATE INDEX "patients_full_name_idx" ON "patients"("full_name");
CREATE INDEX "patients_full_name_trgm_idx" ON "patients" USING GIN ("full_name" gin_trgm_ops);

CREATE UNIQUE INDEX "visits_visit_code_key" ON "visits"("visit_code");
CREATE UNIQUE INDEX "visits_room_id_queue_date_queue_number_key" ON "visits"("room_id", "queue_date", "queue_number");
CREATE INDEX "visits_room_id_queue_date_status_idx" ON "visits"("room_id", "queue_date", "status");
CREATE INDEX "visits_patient_id_created_at_idx" ON "visits"("patient_id", "created_at" DESC);
CREATE INDEX "visits_doctor_id_status_idx" ON "visits"("doctor_id", "status");
CREATE INDEX "visits_status_queue_date_idx" ON "visits"("status", "queue_date");
CREATE INDEX "visits_final_icd10_codes_gin_idx" ON "visits" USING GIN ("final_icd10_codes");

CREATE UNIQUE INDEX "services_code_key" ON "services"("code");
CREATE INDEX "services_category_is_active_idx" ON "services"("category", "is_active");

CREATE UNIQUE INDEX "service_orders_order_code_key" ON "service_orders"("order_code");
CREATE INDEX "service_orders_visit_id_status_idx" ON "service_orders"("visit_id", "status");
CREATE INDEX "service_orders_assigned_room_id_is_paid_status_idx" ON "service_orders"("assigned_room_id", "is_paid", "status");
CREATE INDEX "service_orders_is_paid_status_idx" ON "service_orders"("is_paid", "status");

CREATE UNIQUE INDEX "service_results_service_order_id_key" ON "service_results"("service_order_id");

CREATE UNIQUE INDEX "medicines_internal_code_key" ON "medicines"("internal_code");
CREATE INDEX "medicines_national_drug_code_idx" ON "medicines"("national_drug_code");
CREATE INDEX "medicines_name_idx" ON "medicines"("name");
CREATE INDEX "medicines_name_trgm_idx" ON "medicines" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "medicines_drug_type_is_active_idx" ON "medicines"("drug_type", "is_active");

CREATE UNIQUE INDEX "prescriptions_national_prescription_code_key" ON "prescriptions"("national_prescription_code");
CREATE UNIQUE INDEX "prescriptions_replaced_by_id_key" ON "prescriptions"("replaced_by_id");
CREATE INDEX "prescriptions_visit_id_idx" ON "prescriptions"("visit_id");
CREATE INDEX "prescriptions_patient_id_created_at_idx" ON "prescriptions"("patient_id", "created_at" DESC);
CREATE INDEX "prescriptions_doctor_id_created_at_idx" ON "prescriptions"("doctor_id", "created_at" DESC);
CREATE INDEX "prescriptions_sync_status_created_at_idx" ON "prescriptions"("sync_status", "created_at" DESC);
CREATE INDEX "prescriptions_icd10_codes_gin_idx" ON "prescriptions" USING GIN ("icd10_codes");

CREATE INDEX "prescription_items_prescription_id_idx" ON "prescription_items"("prescription_id");
CREATE INDEX "prescription_items_medicine_id_idx" ON "prescription_items"("medicine_id");

CREATE INDEX "national_sync_logs_prescription_id_created_at_idx" ON "national_sync_logs"("prescription_id", "created_at" DESC);
CREATE INDEX "national_sync_logs_sync_status_next_retry_at_idx" ON "national_sync_logs"("sync_status", "next_retry_at");

CREATE UNIQUE INDEX "invoices_invoice_code_key" ON "invoices"("invoice_code");
CREATE UNIQUE INDEX "invoices_vietqr_transaction_ref_key" ON "invoices"("vietqr_transaction_ref");
CREATE INDEX "invoices_visit_id_invoice_type_idx" ON "invoices"("visit_id", "invoice_type");
CREATE INDEX "invoices_patient_id_created_at_idx" ON "invoices"("patient_id", "created_at" DESC);
CREATE INDEX "invoices_status_paid_at_idx" ON "invoices"("status", "paid_at");
CREATE INDEX "invoices_cashier_id_created_at_idx" ON "invoices"("cashier_id", "created_at" DESC);

CREATE INDEX "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");
CREATE INDEX "invoice_items_service_order_id_idx" ON "invoice_items"("service_order_id");
CREATE INDEX "invoice_items_prescription_id_idx" ON "invoice_items"("prescription_id");

CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at" DESC);
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- =============================================================================
-- FOREIGN KEYS
-- =============================================================================

ALTER TABLE "doctors"
    ADD CONSTRAINT "doctors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "doctors_default_room_id_fkey" FOREIGN KEY ("default_room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "visits"
    ADD CONSTRAINT "visits_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "visits_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "visits_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "visits_receptionist_id_fkey" FOREIGN KEY ("receptionist_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "services"
    ADD CONSTRAINT "services_default_room_id_fkey" FOREIGN KEY ("default_room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_orders"
    ADD CONSTRAINT "service_orders_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "service_orders_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "service_orders_ordered_by_id_fkey" FOREIGN KEY ("ordered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "service_orders_assigned_room_id_fkey" FOREIGN KEY ("assigned_room_id") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "service_results"
    ADD CONSTRAINT "service_results_service_order_id_fkey" FOREIGN KEY ("service_order_id") REFERENCES "service_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "service_results_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "prescriptions"
    ADD CONSTRAINT "prescriptions_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "prescriptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "prescriptions_replaced_by_id_fkey" FOREIGN KEY ("replaced_by_id") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "prescription_items"
    ADD CONSTRAINT "prescription_items_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "prescription_items_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "national_sync_logs"
    ADD CONSTRAINT "national_sync_logs_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "invoices"
    ADD CONSTRAINT "invoices_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "invoices_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "invoices_cashier_id_fkey" FOREIGN KEY ("cashier_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "invoices_void_requested_by_id_fkey" FOREIGN KEY ("void_requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "invoices_void_approved_by_id_fkey" FOREIGN KEY ("void_approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoice_items"
    ADD CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "invoice_items_service_order_id_fkey" FOREIGN KEY ("service_order_id") REFERENCES "service_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "invoice_items_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
    ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
