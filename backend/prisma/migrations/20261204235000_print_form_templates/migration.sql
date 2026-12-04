-- Add print_form_templates JSONB column to clinic_configs for Master Data printable form customization
ALTER TABLE "clinic_configs"
ADD COLUMN IF NOT EXISTS "print_form_templates" JSONB;
