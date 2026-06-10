export enum ResourceAccessLevel {
  None = "None",
  Own = "Own",
  Team = "Team",
  Organization = "Organization",
}

export const RESOURCE_ACCESS_WEIGHT: Record<ResourceAccessLevel, number> = {
  [ResourceAccessLevel.None]: 0,
  [ResourceAccessLevel.Own]: 1,
  [ResourceAccessLevel.Team]: 2,
  [ResourceAccessLevel.Organization]: 3,
};
