-- =============================================================================
-- Danh mục kỹ thuật chuẩn Bộ Y tế (TT 43/2013, TT 21/2017, TT 23/2024/TT-BYT)
-- Liên kết bảng services -> standard_technical_catalog
-- =============================================================================

CREATE TABLE "standard_technical_catalog" (
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "specialty_group" VARCHAR(150) NOT NULL,
    "category" "ServiceCategory" NOT NULL,
    "surgical_class" VARCHAR(30),
    "circular_ref" VARCHAR(100) NOT NULL DEFAULT 'TT 23/2024/TT-BYT',
    "reference_price" DECIMAL(12,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "standard_technical_catalog_pkey" PRIMARY KEY ("code")
);

ALTER TABLE "services"
    ADD COLUMN "standard_technical_code" VARCHAR(50);

CREATE INDEX "standard_technical_catalog_category_is_active_idx"
    ON "standard_technical_catalog"("category", "is_active");

CREATE INDEX "standard_technical_catalog_specialty_group_idx"
    ON "standard_technical_catalog"("specialty_group");

CREATE INDEX "standard_technical_catalog_name_trgm_idx"
    ON "standard_technical_catalog" USING GIN ("name" gin_trgm_ops);

CREATE INDEX "services_national_service_code_idx"
    ON "services"("national_service_code");

CREATE INDEX "services_standard_technical_code_idx"
    ON "services"("standard_technical_code");

ALTER TABLE "services"
    ADD CONSTRAINT "services_standard_technical_code_fkey"
    FOREIGN KEY ("standard_technical_code")
    REFERENCES "standard_technical_catalog"("code")
    ON DELETE SET NULL ON UPDATE CASCADE;
