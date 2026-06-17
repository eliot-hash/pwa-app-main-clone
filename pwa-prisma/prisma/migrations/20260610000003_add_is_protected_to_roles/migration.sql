-- Migration 3: add is_protected to roles
-- AlterTable
ALTER TABLE "roles" ADD COLUMN "is_protected" BOOLEAN NOT NULL DEFAULT false;
