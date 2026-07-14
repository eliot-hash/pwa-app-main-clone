-- Split PWA: one domain fans out to several PWA configs by weight.
CREATE TABLE "pwa_splits" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "domain_id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "team_id" TEXT,
    "owner_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pwa_splits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "pwa_split_items" (
    "id" TEXT NOT NULL,
    "split_id" TEXT NOT NULL,
    "pwa_app_id" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "pwa_split_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pwa_splits_domain_id_key" ON "pwa_splits"("domain_id");

CREATE UNIQUE INDEX "pwa_split_items_split_id_pwa_app_id_key" ON "pwa_split_items"("split_id", "pwa_app_id");

ALTER TABLE "pwa_splits" ADD CONSTRAINT "pwa_splits_domain_id_fkey" FOREIGN KEY ("domain_id") REFERENCES "domains"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pwa_splits" ADD CONSTRAINT "pwa_splits_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "pwa_split_items" ADD CONSTRAINT "pwa_split_items_split_id_fkey" FOREIGN KEY ("split_id") REFERENCES "pwa_splits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pwa_split_items" ADD CONSTRAINT "pwa_split_items_pwa_app_id_fkey" FOREIGN KEY ("pwa_app_id") REFERENCES "pwa_apps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
