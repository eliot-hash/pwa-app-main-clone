-- Migration 8 (§10): drop WorkingObjectType / WorkingObjectUserRelation enums
-- (after working_objects / working_object_team_user dropped).
-- ObjectRelationType НЕ видаляється — поза скоупом редизайну (досі в schema.prisma).
-- DropEnum
DROP TYPE IF EXISTS "WorkingObjectType";
DROP TYPE IF EXISTS "WorkingObjectUserRelation";
