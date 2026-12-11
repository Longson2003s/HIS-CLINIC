-- AlterTable
ALTER TABLE "clinic_configs" ADD COLUMN IF NOT EXISTS "enable_national_prescription_sync" BOOLEAN NOT NULL DEFAULT true;
