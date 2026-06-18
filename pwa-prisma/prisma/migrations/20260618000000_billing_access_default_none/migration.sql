-- Change role_access_profiles.billing_access default from Team to None.
-- None is now an allowed Billing level, so the safe default is no implicit
-- access (consistent with the other resources). Existing rows are untouched —
-- this only affects rows inserted without an explicit billing_access.
ALTER TABLE "role_access_profiles" ALTER COLUMN "billing_access" SET DEFAULT 'None';
