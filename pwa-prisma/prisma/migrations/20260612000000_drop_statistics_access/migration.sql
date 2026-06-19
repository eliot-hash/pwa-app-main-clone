-- Statistics is no longer a standalone access resource; its visibility is
-- derived from PWA access. Drop the now-unused column.
ALTER TABLE "role_access_profiles" DROP COLUMN IF EXISTS "statistics_access";
