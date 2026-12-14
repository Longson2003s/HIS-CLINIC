-- AlterTable
ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "cardiology_exam" JSONB;
