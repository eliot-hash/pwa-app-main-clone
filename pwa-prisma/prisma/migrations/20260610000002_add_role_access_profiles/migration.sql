-- Migration 2 (§10): new table role_access_profiles (§3.2)
-- CreateTable
CREATE TABLE "role_access_profiles" (
    "id" TEXT NOT NULL,
    "pwa_access" "ResourceAccessLevel" NOT NULL DEFAULT 'Own',
    "pushes_access" "ResourceAccessLevel" NOT NULL DEFAULT 'None',
    "domains_access" "ResourceAccessLevel" NOT NULL DEFAULT 'Own',
    "users_access" "ResourceAccessLevel" NOT NULL DEFAULT 'None',
    "statistics_access" "ResourceAccessLevel" NOT NULL DEFAULT 'Own',
    "tokens_access" "ResourceAccessLevel" NOT NULL DEFAULT 'None',
    "billing_access" "ResourceAccessLevel" NOT NULL DEFAULT 'Team',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "role_access_profiles_pkey" PRIMARY KEY ("id")
);
