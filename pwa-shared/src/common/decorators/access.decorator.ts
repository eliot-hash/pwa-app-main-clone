import { SetMetadata } from "@nestjs/common";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import { ResourceAccessLevel } from "../../types/org/roles/enums/resource-access-level.enum";

export const ACCESS_KEY = "require_access";

export interface AccessRequirement {
  resource: ResourceType;
  minLevel: ResourceAccessLevel;
}

export const RequireAccess = (
  resource: ResourceType,
  minLevel: ResourceAccessLevel,
) => SetMetadata(ACCESS_KEY, { resource, minLevel });
