-- Split Pushes: one PWA fans out to several push scenario sets by weight.
-- A subscriber is assigned ONE set at subscribe time (weighted deterministic
-- pick) and receives that set's pushes.

CREATE TABLE "push_splits" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "pwa_app_id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "team_id" TEXT,
    "owner_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_splits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "push_split_items" (
    "id" TEXT NOT NULL,
    "split_id" TEXT NOT NULL,
    "scenario_set_id" TEXT NOT NULL,
    "weight" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "push_split_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "push_splits_pwa_app_id_key" ON "push_splits"("pwa_app_id");
CREATE UNIQUE INDEX "push_split_items_split_id_scenario_set_id_key" ON "push_split_items"("split_id", "scenario_set_id");

ALTER TABLE "push_splits" ADD CONSTRAINT "push_splits_pwa_app_id_fkey" FOREIGN KEY ("pwa_app_id") REFERENCES "pwa_apps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_splits" ADD CONSTRAINT "push_splits_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "push_split_items" ADD CONSTRAINT "push_split_items_split_id_fkey" FOREIGN KEY ("split_id") REFERENCES "push_splits"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_split_items" ADD CONSTRAINT "push_split_items_scenario_set_id_fkey" FOREIGN KEY ("scenario_set_id") REFERENCES "push_scenario_sets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Subscriber's assigned scenario set (null → fall back to the PWA's pushConfig).
ALTER TABLE "push_subscribers" ADD COLUMN "assigned_scenario_set_id" TEXT;
ALTER TABLE "push_subscribers" ADD CONSTRAINT "push_subscribers_assigned_scenario_set_id_fkey" FOREIGN KEY ("assigned_scenario_set_id") REFERENCES "push_scenario_sets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
