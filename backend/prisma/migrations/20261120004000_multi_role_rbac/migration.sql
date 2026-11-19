-- Multi-role RBAC support: allow assigning multiple roles (1..4) per user account
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "roles" "UserRole"[] NOT NULL DEFAULT ARRAY[]::"UserRole"[];

-- Backfill existing users so roles array contains their current primary role
UPDATE "users"
SET "roles" = ARRAY["role"]
WHERE array_length("roles", 1) IS NULL;

-- GIN index for fast multi-role filtering
CREATE INDEX IF NOT EXISTS "users_roles_gin_idx" ON "users" USING GIN ("roles");
