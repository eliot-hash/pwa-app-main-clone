-- Simple geo cloaking config (panel): named set of allowed geolocations,
-- separate from the Cloak/segments/branches engine. A PWA references one via
-- pwa_apps.cloak_config_id.

CREATE TABLE "cloak_configs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "allowed_geos" TEXT[],
    "org_id" TEXT,
    "team_id" TEXT,
    "owner_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cloak_configs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cloak_configs_org_id_idx" ON "cloak_configs"("org_id");

ALTER TABLE "cloak_configs" ADD CONSTRAINT "cloak_configs_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- PWA references its cloak config (static selection made at create time).
ALTER TABLE "pwa_apps" ADD COLUMN "cloak_config_id" TEXT;
ALTER TABLE "pwa_apps" ADD CONSTRAINT "pwa_apps_cloak_config_id_fkey" FOREIGN KEY ("cloak_config_id") REFERENCES "cloak_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
