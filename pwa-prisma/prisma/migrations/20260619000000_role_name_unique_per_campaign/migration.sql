-- Enforce role-name uniqueness per campaign for non-team roles (campaign +
-- system), including the seeded default roles. Team roles keep independent
-- names per team. Implemented with partial unique indexes (Prisma can't
-- express WHERE on @@unique), replacing the prior 3-column unique.
DROP INDEX IF EXISTS "roles_name_campaign_id_team_id_key";

CREATE UNIQUE INDEX "roles_name_campaign_id_key"
  ON "roles" ("name", "campaign_id")
  WHERE "team_id" IS NULL;

CREATE UNIQUE INDEX "roles_name_team_id_key"
  ON "roles" ("name", "team_id")
  WHERE "team_id" IS NOT NULL;
