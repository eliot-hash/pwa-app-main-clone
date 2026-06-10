-- Migration 3 (§10): add is_protected to roles (§3.3)
-- AlterTable
ALTER TABLE "roles" ADD COLUMN "is_protected" BOOLEAN NOT NULL DEFAULT false;
