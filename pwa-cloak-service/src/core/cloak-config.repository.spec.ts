import { CloakConfigRepository } from "./cloak-config.repository";
import { ScopeType } from "@pwa/shared";

describe("CloakConfigRepository.resolveCreatorContext", () => {
  const teamUserFindUnique = jest.fn();
  const orgUserFindUnique = jest.fn();
  const repo = new CloakConfigRepository({
    teamUser: { findUnique: teamUserFindUnique },
    organizationUser: { findUnique: orgUserFindUnique },
  } as any);

  beforeEach(() => {
    teamUserFindUnique.mockReset();
    orgUserFindUnique.mockReset();
  });

  it("resolves a team member's org through their team", async () => {
    teamUserFindUnique.mockResolvedValue({
      teamId: "team-1",
      team: { orgId: "org-1" },
    });

    await expect(
      repo.resolveCreatorContext("user-1", ScopeType.TEAM),
    ).resolves.toEqual({ orgId: "org-1", teamId: "team-1" });
  });

  it("resolves an org member's org from the membership row", async () => {
    orgUserFindUnique.mockResolvedValue({ orgId: "org-2" });

    await expect(
      repo.resolveCreatorContext("user-2", ScopeType.CAMPAIGN),
    ).resolves.toEqual({ orgId: "org-2", teamId: null });
  });

  // A SYSTEM admin has no membership row; writing a claimed org id here would
  // violate cloak_configs_org_id_fkey.
  it("falls back to null instead of a stale org id when there is no membership", async () => {
    orgUserFindUnique.mockResolvedValue(null);

    await expect(
      repo.resolveCreatorContext("user-3", ScopeType.SYSTEM),
    ).resolves.toEqual({ orgId: null, teamId: null });

    teamUserFindUnique.mockResolvedValue(null);
    await expect(
      repo.resolveCreatorContext("user-4", ScopeType.TEAM),
    ).resolves.toEqual({ orgId: null, teamId: null });
  });

  it("returns nulls for an anonymous caller without touching the db", async () => {
    await expect(
      repo.resolveCreatorContext(undefined, undefined),
    ).resolves.toEqual({ orgId: null, teamId: null });
    expect(orgUserFindUnique).not.toHaveBeenCalled();
    expect(teamUserFindUnique).not.toHaveBeenCalled();
  });
});
