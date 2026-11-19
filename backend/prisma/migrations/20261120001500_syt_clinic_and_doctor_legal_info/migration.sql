-- =============================================================================
-- SYT Declaration & E-Prescription Legal Fields for ClinicConfig & Doctor
-- =============================================================================

ALTER TABLE "clinic_configs"
    ADD COLUMN "health_department" VARCHAR(150),
    ADD COLUMN "organization_form" VARCHAR(150),
    ADD COLUMN "province" VARCHAR(100),
    ADD COLUMN "ward" VARCHAR(150),
    ADD COLUMN "secondary_phone" VARCHAR(20),
    ADD COLUMN "email" VARCHAR(150),
    ADD COLUMN "contact_email_portal" VARCHAR(150),
    ADD COLUMN "website" VARCHAR(150),
    ADD COLUMN "business_license_date" VARCHAR(100),
    ADD COLUMN "insurance_code" VARCHAR(20),
    ADD COLUMN "operating_license_no" VARCHAR(100),
    ADD COLUMN "operating_license_date" VARCHAR(30),
    ADD COLUMN "operating_license_issuer" VARCHAR(150),
    ADD COLUMN "representative_cccd" VARCHAR(30),
    ADD COLUMN "representative_cchn_no" VARCHAR(100),
    ADD COLUMN "representative_cchn_date" VARCHAR(30),
    ADD COLUMN "representative_cchn_issuer" VARCHAR(150),
    ADD COLUMN "working_hours" TEXT,
    ADD COLUMN "professional_scope" TEXT,
    ADD COLUMN "invoice_entity_name" VARCHAR(255),
    ADD COLUMN "invoice_address" TEXT;

ALTER TABLE "doctors"
    ALTER COLUMN "specialty" TYPE VARCHAR(200),
    ADD COLUMN "dob" VARCHAR(20),
    ADD COLUMN "cccd" VARCHAR(30),
    ADD COLUMN "license_issue_date" VARCHAR(30),
    ADD COLUMN "license_issuer" VARCHAR(150),
    ADD COLUMN "scope_adjustment_decision" TEXT;
