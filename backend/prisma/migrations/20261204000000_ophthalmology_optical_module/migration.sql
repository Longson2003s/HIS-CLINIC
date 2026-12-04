-- Ophthalmology & Optical Master Data Module Migration (ClinicEyes HIS)

-- 1. Extend existing enums
ALTER TYPE "RoomType" ADD VALUE IF NOT EXISTS 'OPTICAL';
ALTER TYPE "InvoiceType" ADD VALUE IF NOT EXISTS 'OPTICAL';
ALTER TYPE "InvoiceItemType" ADD VALUE IF NOT EXISTS 'OPTICAL_PRODUCT';

-- 2. New enums
CREATE TYPE "OpticalProductCategory" AS ENUM ('LENS', 'FRAME', 'CONTACT_LENS', 'ACCESSORY');
CREATE TYPE "OpticalBrandScope" AS ENUM ('LENS', 'FRAME', 'BOTH');
CREATE TYPE "OpticalOrderStatus" AS ENUM ('PRESCRIBED', 'ORDERED', 'PAID', 'IN_LAB', 'READY', 'DELIVERED', 'CANCELLED');
CREATE TYPE "PriceUpdateSource" AS ENUM ('BULK_RULE', 'XLSX_IMPORT', 'MANUAL');

-- 3. Extend existing tables
ALTER TABLE "patients"
  ADD COLUMN IF NOT EXISTS "ethnicity" VARCHAR(60) DEFAULT 'Kinh',
  ADD COLUMN IF NOT EXISTS "occupation" VARCHAR(120);

ALTER TABLE "prescription_items"
  ADD COLUMN IF NOT EXISTS "eye_side" VARCHAR(10);

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "is_retail_optical" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "invoice_items"
  ADD COLUMN IF NOT EXISTS "optical_prescription_id" UUID,
  ADD COLUMN IF NOT EXISTS "optical_product_id" UUID;

-- 4. Create EyeExamRecord table (OP002_BYT)
CREATE TABLE "eye_exam_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "form_code" VARCHAR(30) NOT NULL,
  "visit_id" UUID NOT NULL,
  "patient_id" UUID NOT NULL,
  "old_glass" JSONB,
  "current_refraction" JSONB,
  "cycloplegic_refraction" JSONB,
  "skiascopy_od" VARCHAR(120),
  "skiascopy_os" VARCHAR(120),
  "recommended_glass" JSONB,
  "iop_od" DECIMAL(5, 1),
  "iop_os" DECIMAL(5, 1),
  "iop_method" VARCHAR(30),
  "iop_measured_at" TIMESTAMPTZ(6),
  "slit_lamp" JSONB,
  "conclusion" TEXT,
  "refraction_advice" TEXT,
  "ocular_history" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "eye_exam_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "eye_exam_records_form_code_key" ON "eye_exam_records"("form_code");
CREATE UNIQUE INDEX "eye_exam_records_visit_id_key" ON "eye_exam_records"("visit_id");
CREATE INDEX "eye_exam_records_patient_id_created_at_idx" ON "eye_exam_records"("patient_id", "created_at" DESC);

-- 5. Create OpticalBrand table
CREATE TABLE "optical_brands" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(30) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "country" VARCHAR(100),
  "scope" "OpticalBrandScope" NOT NULL DEFAULT 'BOTH',
  "default_margin_pct" DECIMAL(5, 2),
  "contact_note" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "optical_brands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "optical_brands_code_key" ON "optical_brands"("code");
CREATE UNIQUE INDEX "optical_brands_name_key" ON "optical_brands"("name");
CREATE INDEX "optical_brands_scope_is_active_idx" ON "optical_brands"("scope", "is_active");

-- 6. Create OpticalProduct table (Lenses, Frames, Contact Lenses, Accessories)
CREATE TABLE "optical_products" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sku" VARCHAR(60) NOT NULL,
  "brand_id" UUID NOT NULL,
  "category" "OpticalProductCategory" NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "unit" VARCHAR(30) NOT NULL DEFAULT 'Cặp',
  "refractive_index" VARCHAR(20),
  "lens_design" VARCHAR(50),
  "coatings" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "sph_min" DECIMAL(5, 2),
  "sph_max" DECIMAL(5, 2),
  "cyl_min" DECIMAL(5, 2),
  "cyl_max" DECIMAL(5, 2),
  "is_rx_order" BOOLEAN NOT NULL DEFAULT false,
  "frame_material" VARCHAR(80),
  "frame_style" VARCHAR(80),
  "frame_color" VARCHAR(80),
  "frame_size" VARCHAR(40),
  "target_gender" VARCHAR(30),
  "manufacturer_price" DECIMAL(12, 2) NOT NULL,
  "cost_price" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "sell_price" DECIMAL(12, 2) NOT NULL,
  "stock_quantity" INTEGER NOT NULL DEFAULT 0,
  "min_stock_level" INTEGER NOT NULL DEFAULT 2,
  "last_price_updated_at" TIMESTAMPTZ(6),
  "notes" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "optical_products_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "optical_products_sku_key" ON "optical_products"("sku");
CREATE INDEX "optical_products_brand_id_category_is_active_idx" ON "optical_products"("brand_id", "category", "is_active");
CREATE INDEX "optical_products_category_refractive_index_idx" ON "optical_products"("category", "refractive_index");
CREATE INDEX "optical_products_name_idx" ON "optical_products"("name");

-- 7. Create OpticalPriceBatch & OpticalPriceHistory tables (Brand Price Update Audit)
CREATE TABLE "optical_price_batches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_code" VARCHAR(30) NOT NULL,
  "brand_id" UUID,
  "source" "PriceUpdateSource" NOT NULL,
  "rule_summary" VARCHAR(255),
  "reason" TEXT,
  "affected_count" INTEGER NOT NULL DEFAULT 0,
  "applied_by_id" UUID NOT NULL,
  "effective_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "optical_price_batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "optical_price_batches_batch_code_key" ON "optical_price_batches"("batch_code");
CREATE INDEX "optical_price_batches_brand_id_created_at_idx" ON "optical_price_batches"("brand_id", "created_at" DESC);

CREATE TABLE "optical_price_histories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "old_manufacturer_price" DECIMAL(12, 2) NOT NULL,
  "new_manufacturer_price" DECIMAL(12, 2) NOT NULL,
  "old_cost_price" DECIMAL(12, 2) NOT NULL,
  "new_cost_price" DECIMAL(12, 2) NOT NULL,
  "old_sell_price" DECIMAL(12, 2) NOT NULL,
  "new_sell_price" DECIMAL(12, 2) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "optical_price_histories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "optical_price_histories_product_id_created_at_idx" ON "optical_price_histories"("product_id", "created_at" DESC);
CREATE INDEX "optical_price_histories_batch_id_idx" ON "optical_price_histories"("batch_id");

-- 8. Create OpticalPrescription table (OP002_BYT Spectacle Prescription & Optical Order)
CREATE TABLE "optical_prescriptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(30) NOT NULL,
  "visit_id" UUID NOT NULL,
  "patient_id" UUID NOT NULL,
  "doctor_id" UUID NOT NULL,
  "od_sph" VARCHAR(20),
  "od_cyl" VARCHAR(20),
  "od_axis" INTEGER,
  "od_add" VARCHAR(20),
  "od_va" VARCHAR(20),
  "os_sph" VARCHAR(20),
  "os_cyl" VARCHAR(20),
  "os_axis" INTEGER,
  "os_add" VARCHAR(20),
  "os_va" VARCHAR(20),
  "pd_far" VARCHAR(20),
  "pd_near" VARCHAR(20),
  "recommended_lens_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "renewal_targets" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "lens_product_id" UUID,
  "lens_product_name" VARCHAR(255),
  "lens_quantity" INTEGER NOT NULL DEFAULT 1,
  "lens_unit_price" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "frame_product_id" UUID,
  "frame_product_name" VARCHAR(255),
  "frame_unit_price" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "assembly_fee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "total_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "advice" TEXT,
  "lab_notes" TEXT,
  "status" "OpticalOrderStatus" NOT NULL DEFAULT 'PRESCRIBED',
  "is_paid" BOOLEAN NOT NULL DEFAULT false,
  "delivered_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "optical_prescriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "optical_prescriptions_code_key" ON "optical_prescriptions"("code");
CREATE INDEX "optical_prescriptions_visit_id_idx" ON "optical_prescriptions"("visit_id");
CREATE INDEX "optical_prescriptions_patient_id_created_at_idx" ON "optical_prescriptions"("patient_id", "created_at" DESC);
CREATE INDEX "optical_prescriptions_status_is_paid_idx" ON "optical_prescriptions"("status", "is_paid");

-- 9. Indexes on extended columns & Foreign Keys
CREATE INDEX IF NOT EXISTS "invoices_is_retail_optical_created_at_idx" ON "invoices"("is_retail_optical", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "invoice_items_optical_prescription_id_idx" ON "invoice_items"("optical_prescription_id");
CREATE INDEX IF NOT EXISTS "invoice_items_optical_product_id_idx" ON "invoice_items"("optical_product_id");

ALTER TABLE "eye_exam_records"
  ADD CONSTRAINT "eye_exam_records_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "eye_exam_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "optical_products"
  ADD CONSTRAINT "optical_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "optical_brands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "optical_price_batches"
  ADD CONSTRAINT "optical_price_batches_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "optical_brands"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_price_batches_applied_by_id_fkey" FOREIGN KEY ("applied_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "optical_price_histories"
  ADD CONSTRAINT "optical_price_histories_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "optical_price_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_price_histories_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "optical_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "optical_prescriptions"
  ADD CONSTRAINT "optical_prescriptions_visit_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_prescriptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_prescriptions_lens_product_id_fkey" FOREIGN KEY ("lens_product_id") REFERENCES "optical_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "optical_prescriptions_frame_product_id_fkey" FOREIGN KEY ("frame_product_id") REFERENCES "optical_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoice_items"
  ADD CONSTRAINT "invoice_items_optical_prescription_id_fkey" FOREIGN KEY ("optical_prescription_id") REFERENCES "optical_prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "invoice_items_optical_product_id_fkey" FOREIGN KEY ("optical_product_id") REFERENCES "optical_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
