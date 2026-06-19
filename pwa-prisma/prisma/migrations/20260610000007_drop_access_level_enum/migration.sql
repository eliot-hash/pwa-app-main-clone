-- Migration 7: drop old AccessLevel enum (after global_access_rules dropped)
-- DropEnum
DROP TYPE IF EXISTS "AccessLevel";
