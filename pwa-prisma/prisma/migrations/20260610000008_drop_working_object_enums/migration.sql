-- Migration 8: drop WorkingObjectType / WorkingObjectUserRelation enums
-- (after working_objects / working_object_team_user dropped).
-- ObjectRelationType is NOT dropped — out of scope for this redesign (still in schema.prisma).
-- DropEnum
DROP TYPE IF EXISTS "WorkingObjectType";
DROP TYPE IF EXISTS "WorkingObjectUserRelation";
