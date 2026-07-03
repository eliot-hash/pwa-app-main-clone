export interface InviteRoleSummary {
  id: number;
  name: string;
}

export interface InviteTeamSummary {
  id: string;
  name: string;
}

export interface InviteResponseDto {
  id: string;
  token: string;
  inviteUrl: string;
  campaignId: string;
  teamId: string;
  roleId: number;
  maxUses: number;
  usedCount: number;
  revoked: boolean;
  createdAt: string;
  role?: InviteRoleSummary;
  team?: InviteTeamSummary;
}

/**
 * Public validation response. Intentionally light: never leaks why an invite is
 * inactive (not-found / revoked / exhausted) — only `isActive` plus role/team
 * info when active.
 */
export interface ValidateInviteResponseDto {
  isActive: boolean;
  role?: InviteRoleSummary;
  team?: InviteTeamSummary;
}

/** Result of a consume operation — data the auth-service needs to mint a JWT. */
export interface ConsumeInviteResultDto {
  teamId: string;
  campaignId: string;
  roleId: number;
}
