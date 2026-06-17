-- Migration 4: add access_profile_id to roles
-- AlterTable
ALTER TABLE "roles" ADD COLUMN "access_profile_id" TEXT;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_access_profile_id_fkey" FOREIGN KEY ("access_profile_id") REFERENCES "role_access_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
