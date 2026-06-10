-- Migration 6 (§10): drop legacy Sharing / GlobalAccess / WorkingObject tables.
-- CASCADE прибирає FK-залежності між цими таблицями незалежно від порядку.
-- DropTable
DROP TABLE IF EXISTS "shares_role" CASCADE;
DROP TABLE IF EXISTS "shares_user_profile" CASCADE;
DROP TABLE IF EXISTS "global_access_user" CASCADE;
DROP TABLE IF EXISTS "role_access" CASCADE;
DROP TABLE IF EXISTS "working_object_pwa" CASCADE;
DROP TABLE IF EXISTS "working_object_cloak" CASCADE;
DROP TABLE IF EXISTS "working_object_pixel_token" CASCADE;
DROP TABLE IF EXISTS "working_object_campaign" CASCADE;
DROP TABLE IF EXISTS "working_object_team" CASCADE;
DROP TABLE IF EXISTS "working_object_team_user" CASCADE;
DROP TABLE IF EXISTS "working_objects" CASCADE;
DROP TABLE IF EXISTS "access_profiles" CASCADE;
DROP TABLE IF EXISTS "global_access_rules" CASCADE;
DROP TABLE IF EXISTS "crud_access_rules" CASCADE;
