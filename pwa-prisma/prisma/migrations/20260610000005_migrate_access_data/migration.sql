-- Migration 5: data migration GlobalAccessRules -> RoleAccessProfile.
-- Every role gets its own (1:1) role_access_profiles row.
--   Step A — default organization roles, matched by (old name + priority) so that
--            custom roles manually renamed to the same name are not affected:
--              "Владелец Кампании" (20) -> "Company owner"  (all 7 = Organization, is_protected=true)
--              "Тимлид"            (40) -> "Team Lead"       (all 7 = Team)
--              "Медиабаер"         (50) -> "Media Buyer"     (own profile)
--            For these roles the previous globalRules are IGNORED (standardization).
--   Step B — all other (custom) roles: convert GlobalAccessRules -> RoleAccessProfile:
--              level: None->None, View->Own, Edit->Team, Manage->Organization
--              all new resources with no analog (pwa/pushes/domains/tokens) -> Own
--              statistics <- stat_access (general mapping), users <- users_access (special mapping)
--              billing -> Team (Own is not supported for Billing)
--            usersAccess special mapping: None->None, View->Team, Edit->Team, Manage->Organization

DO $$
DECLARE
  r        RECORD;
  v_id     TEXT;
  v_stat   "ResourceAccessLevel";
  v_users  "ResourceAccessLevel";
BEGIN
  FOR r IN
    SELECT ro.id   AS role_id,
           ro.name AS role_name,
           ro.priority,
           gar.stat_access  AS stat_access,
           gar.users_access AS users_access
    FROM "roles" ro
    LEFT JOIN "role_access"         rac ON rac.role_id = ro.id
    LEFT JOIN "access_profiles"     ap  ON ap.id = rac.access_profile_id
    LEFT JOIN "global_access_rules" gar ON gar.id = ap.global_rules_id
  LOOP
    v_id := gen_random_uuid()::text;

    -- Step A: default roles (name + priority)
    IF r.role_name = 'Владелец Кампании' AND r.priority = 20 THEN
      INSERT INTO "role_access_profiles"
        (id, pwa_access, pushes_access, domains_access, users_access, statistics_access, tokens_access, billing_access, created_at, updated_at)
      VALUES
        (v_id, 'Organization', 'Organization', 'Organization', 'Organization', 'Organization', 'Organization', 'Organization', now(), now());
      UPDATE "roles" SET name = 'Company owner', is_protected = true, access_profile_id = v_id WHERE id = r.role_id;

    ELSIF r.role_name = 'Тимлид' AND r.priority = 40 THEN
      INSERT INTO "role_access_profiles"
        (id, pwa_access, pushes_access, domains_access, users_access, statistics_access, tokens_access, billing_access, created_at, updated_at)
      VALUES
        (v_id, 'Team', 'Team', 'Team', 'Team', 'Team', 'Team', 'Team', now(), now());
      UPDATE "roles" SET name = 'Team Lead', access_profile_id = v_id WHERE id = r.role_id;

    ELSIF r.role_name = 'Медиабаер' AND r.priority = 50 THEN
      INSERT INTO "role_access_profiles"
        (id, pwa_access, pushes_access, domains_access, users_access, statistics_access, tokens_access, billing_access, created_at, updated_at)
      VALUES
        (v_id, 'Own', 'Own', 'Own', 'None', 'Own', 'Own', 'Team', now(), now());
      UPDATE "roles" SET name = 'Media Buyer', access_profile_id = v_id WHERE id = r.role_id;

    -- Step B: custom roles — conversion
    ELSE
      v_stat := (CASE r.stat_access
        WHEN 'None'   THEN 'None'
        WHEN 'View'   THEN 'Own'
        WHEN 'Edit'   THEN 'Team'
        WHEN 'Manage' THEN 'Organization'
        ELSE 'Own'                       -- role without global_access_rules -> default Own
      END)::"ResourceAccessLevel";

      v_users := (CASE r.users_access
        WHEN 'None'   THEN 'None'
        WHEN 'View'   THEN 'Team'        -- special mapping: Users does not support Own
        WHEN 'Edit'   THEN 'Team'
        WHEN 'Manage' THEN 'Organization'
        ELSE 'None'                      -- role without global_access_rules -> default None
      END)::"ResourceAccessLevel";

      INSERT INTO "role_access_profiles"
        (id, pwa_access, pushes_access, domains_access, users_access, statistics_access, tokens_access, billing_access, created_at, updated_at)
      VALUES
        (v_id, 'Own', 'Own', 'Own', v_users, v_stat, 'Own', 'Team', now(), now());
      UPDATE "roles" SET access_profile_id = v_id WHERE id = r.role_id;
    END IF;
  END LOOP;

  -- Safety-check: warn about profiles that violate the allowed-levels table.
  -- With a correct mapping there should be no violations; if any exist — log a
  -- WARNING, the migration does NOT fail.
  FOR r IN
    SELECT ro.id AS role_id,
           rap.users_access, rap.pwa_access, rap.domains_access, rap.statistics_access, rap.billing_access
    FROM "roles" ro
    JOIN "role_access_profiles" rap ON rap.id = ro.access_profile_id
    WHERE rap.users_access = 'Own'
       OR rap.pwa_access = 'None'
       OR rap.domains_access = 'None'
       OR rap.statistics_access = 'None'
       OR rap.billing_access IN ('None', 'Own')
  LOOP
    RAISE WARNING 'RoleAccessProfile for role % violates allowed levels (users=%, pwa=%, domains=%, statistics=%, billing=%) — kept as-is for manual fix',
      r.role_id, r.users_access, r.pwa_access, r.domains_access, r.statistics_access, r.billing_access;
  END LOOP;
END $$;
