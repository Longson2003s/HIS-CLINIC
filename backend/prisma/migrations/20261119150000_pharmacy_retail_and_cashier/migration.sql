-- =============================================================================
-- Pharmacy Retail Sales & Cashier Enhancements
-- Make invoices.visit_id & invoices.patient_id nullable for walk-in retail pharmacy
-- Add customer info, retail flag, notes, and invoice_items.medicine_id
-- =============================================================================

ALTER TABLE "invoices"
    ALTER COLUMN "visit_id" DROP NOT NULL,
    ALTER COLUMN "patient_id" DROP NOT NULL,
    ADD COLUMN "customer_name" VARCHAR(150),
    ADD COLUMN "customer_phone" VARCHAR(20),
    ADD COLUMN "is_retail_pharmacy" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "notes" TEXT;

ALTER TABLE "invoice_items"
    ADD COLUMN "medicine_id" UUID,
    ADD COLUMN "usage_instruction" TEXT;

CREATE INDEX "invoices_is_retail_pharmacy_created_at_idx"
    ON "invoices"("is_retail_pharmacy", "created_at" DESC);

CREATE INDEX "invoice_items_medicine_id_idx"
    ON "invoice_items"("medicine_id");

ALTER TABLE "invoice_items"
    ADD CONSTRAINT "invoice_items_medicine_id_fkey"
    FOREIGN KEY ("medicine_id")
    REFERENCES "medicines"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
