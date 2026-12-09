-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReceptionTicketStatus') THEN
    CREATE TYPE "ReceptionTicketStatus" AS ENUM ('WAITING', 'CALLING', 'DONE', 'SKIPPED');
  END IF;
END $$;

-- AlterTable visits: add call announcement tracking columns
ALTER TABLE "visits"
  ADD COLUMN IF NOT EXISTS "called_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "announce_token" INTEGER NOT NULL DEFAULT 0;

-- CreateTable reception_tickets
CREATE TABLE IF NOT EXISTS "reception_tickets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "queue_date" DATE NOT NULL,
  "sequence_number" INTEGER NOT NULL,
  "ticket_number" VARCHAR(16) NOT NULL,
  "status" "ReceptionTicketStatus" NOT NULL DEFAULT 'WAITING',
  "device_key" VARCHAR(512),
  "called_at" TIMESTAMPTZ(6),
  "announce_token" INTEGER NOT NULL DEFAULT 0,
  "called_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reception_tickets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reception_tickets_called_by_id_fkey"
    FOREIGN KEY ("called_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "reception_tickets_queue_date_sequence_number_key"
  ON "reception_tickets"("queue_date", "sequence_number");

CREATE INDEX IF NOT EXISTS "reception_tickets_queue_date_status_sequence_number_idx"
  ON "reception_tickets"("queue_date", "status", "sequence_number");

CREATE INDEX IF NOT EXISTS "reception_tickets_queue_date_device_key_idx"
  ON "reception_tickets"("queue_date", "device_key");
