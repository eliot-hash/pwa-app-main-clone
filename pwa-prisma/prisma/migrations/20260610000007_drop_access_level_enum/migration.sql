-- Migration 7 (§10): drop old AccessLevel enum (after global_access_rules dropped)
-- DropEnum
DROP TYPE IF EXISTS "AccessLevel";
