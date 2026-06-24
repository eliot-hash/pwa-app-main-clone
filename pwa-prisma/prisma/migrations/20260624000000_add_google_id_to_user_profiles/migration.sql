-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "google_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_google_id_key" ON "user_profiles"("google_id");
