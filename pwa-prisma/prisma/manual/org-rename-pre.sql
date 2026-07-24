-- Runs BEFORE `prisma db push`. Renames the Campaign→Organization tables and the
-- campaign_id → org_id columns IN PLACE, so `db push` sees the schema already
-- renamed and treats it as a no-op. A plain `db push` would interpret a rename as
-- drop + create → total data loss on tenants, balances, crypto payments, etc.
-- Idempotent: every step is guarded, so re-runs are a no-op.

-- 1) Rename the 5 tenant tables. FKs and indexes follow the table automatically.
DO $$
BEGIN
  IF to_regclass('public.campaigns') IS NOT NULL AND to_regclass('public.organizations') IS NULL THEN
    ALTER TABLE campaigns RENAME TO organizations;
  END IF;
  IF to_regclass('public.campaign_users') IS NOT NULL AND to_regclass('public.organization_users') IS NULL THEN
    ALTER TABLE campaign_users RENAME TO organization_users;
  END IF;
  IF to_regclass('public.campaign_balances') IS NOT NULL AND to_regclass('public.organization_balances') IS NULL THEN
    ALTER TABLE campaign_balances RENAME TO organization_balances;
  END IF;
  IF to_regclass('public.campaign_balance_operations') IS NOT NULL AND to_regclass('public.organization_balance_operations') IS NULL THEN
    ALTER TABLE campaign_balance_operations RENAME TO organization_balance_operations;
  END IF;
  IF to_regclass('public.campaign_crypto_payments') IS NOT NULL AND to_regclass('public.organization_crypto_payments') IS NULL THEN
    ALTER TABLE campaign_crypto_payments RENAME TO organization_crypto_payments;
  END IF;
END $$;

-- 2) Rename every remaining campaign_id column to org_id, wherever it still
-- exists. Postgres auto-updates dependent FK constraints and index definitions
-- (incl. the role/crypto partial-unique indexes) to reference the new name.
-- `created_by_campaign_user_id` is a different column and is left untouched
-- (it is dropped later, in the access-model phase).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name = 'campaign_id'
  LOOP
    EXECUTE format('ALTER TABLE public.%I RENAME COLUMN campaign_id TO org_id', r.table_name);
  END LOOP;
END $$;

-- 3) Drop the obsolete campaign-named partial-unique index (it survives the
-- table rename under its old name); the migrator recreates it as
-- organization_crypto_payments_org_waiting_unique after db push.
DROP INDEX IF EXISTS campaign_crypto_payments_campaign_waiting_unique;
