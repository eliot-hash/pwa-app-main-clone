-- Migration 5 (§10): data migration GlobalAccessRules -> RoleAccessProfile.
-- Кожна роль отримує власний (1:1) рядок role_access_profiles (DP16).
--   Крок А — дефолтні ролі організацій (§9), визначаються за (старою назвою + priority),
--            щоб не зачепити кастомні ролі, перейменовані вручну на ту саму назву:
--              "Владелец Кампании" (20) -> "Company owner"  (всі 7 = Organization, is_protected=true)
--              "Тимлид"            (40) -> "Team Lead"       (всі 7 = Team)
--              "Медиабаер"         (50) -> "Media Buyer"     (own-профіль §9)
--            Для цих ролей попередні globalRules ІГНОРУЮТЬСЯ (стандартизація).
--   Крок Б — усі інші (кастомні) ролі: конвертація GlobalAccessRules -> RoleAccessProfile за DP1:
--              level: None->None, View->Own, Edit->Team, Manage->Organization
--              усі нові ресурси без аналога (pwa/pushes/domains/tokens) -> Own
--              statistics <- stat_access (загальний маппінг), users <- users_access (спец. маппінг)
--              billing -> Team (Own не підтримується для Billing, §2.1)
--            usersAccess спец. маппінг (DP1): None->None, View->Team, Edit->Team, Manage->Organization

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

    -- Крок А: дефолтні ролі (назва + priority)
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

    -- Крок Б: кастомні ролі — конвертація за DP1
    ELSE
      v_stat := (CASE r.stat_access
        WHEN 'None'   THEN 'None'
        WHEN 'View'   THEN 'Own'
        WHEN 'Edit'   THEN 'Team'
        WHEN 'Manage' THEN 'Organization'
        ELSE 'Own'                       -- роль без global_access_rules -> дефолт Own
      END)::"ResourceAccessLevel";

      v_users := (CASE r.users_access
        WHEN 'None'   THEN 'None'
        WHEN 'View'   THEN 'Team'        -- спец. маппінг: Users не підтримує Own (§2.1)
        WHEN 'Edit'   THEN 'Team'
        WHEN 'Manage' THEN 'Organization'
        ELSE 'None'                      -- роль без global_access_rules -> дефолт None
      END)::"ResourceAccessLevel";

      INSERT INTO "role_access_profiles"
        (id, pwa_access, pushes_access, domains_access, users_access, statistics_access, tokens_access, billing_access, created_at, updated_at)
      VALUES
        (v_id, 'Own', 'Own', 'Own', v_users, v_stat, 'Own', 'Team', now(), now());
      UPDATE "roles" SET access_profile_id = v_id WHERE id = r.role_id;
    END IF;
  END LOOP;

  -- Safety-check (§6.6 / TASK-002): попередження для профілів, що порушують табл. 2.1.
  -- За коректного маппінгу DP1 порушень бути не повинно; якщо є — лог WARNING, міграція НЕ падає.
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
    RAISE WARNING 'RoleAccessProfile for role % violates table 2.1 (users=%, pwa=%, domains=%, statistics=%, billing=%) — kept as-is for manual fix',
      r.role_id, r.users_access, r.pwa_access, r.domains_access, r.statistics_access, r.billing_access;
  END LOOP;
END $$;
