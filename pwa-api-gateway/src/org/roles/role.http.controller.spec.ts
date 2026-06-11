import { RoleHttpController } from "./role.http.controller";
import { RoleGrpcClient } from "./role.grpc.client";
import { AccessProfileDto } from "../../../../pwa-shared/src/types/org/roles/dto/access-profile.dto";
import { ResourceAccessLevel } from "../../../../pwa-shared/src/types/org/roles/enums/resource-access-level.enum";

describe("RoleHttpController — access profile endpoints", () => {
  let controller: RoleHttpController;
  let client: jest.Mocked<Pick<RoleGrpcClient, "getAccessProfile" | "updateAccessProfile">>;

  const roleId = "role-123";
  const req = { headers: { authorization: "Bearer token" } } as any;

  const fullProfile: AccessProfileDto = {
    pwaAccess: ResourceAccessLevel.Team,
    pushesAccess: ResourceAccessLevel.Team,
    domainsAccess: ResourceAccessLevel.Team,
    usersAccess: ResourceAccessLevel.Team,
    statisticsAccess: ResourceAccessLevel.Team,
    tokensAccess: ResourceAccessLevel.Team,
    billingAccess: ResourceAccessLevel.Team,
  };

  beforeEach(() => {
    client = {
      getAccessProfile: jest.fn(),
      updateAccessProfile: jest.fn(),
    };
    controller = new RoleHttpController(client as unknown as RoleGrpcClient);
  });

  describe("GET /roles/:id/access", () => {
    it("delegates to client.getAccessProfile with id and metadata", async () => {
      const expected = { roleId, access: fullProfile };
      client.getAccessProfile.mockResolvedValue(expected);

      const res = await controller.getAccessProfile(roleId, req);

      expect(client.getAccessProfile).toHaveBeenCalledTimes(1);
      expect(client.getAccessProfile).toHaveBeenCalledWith(
        roleId,
        expect.anything(),
      );
      expect(res).toEqual(expected);
    });
  });

  describe("PUT /roles/:id/access", () => {
    it("delegates to client.updateAccessProfile with id, body and metadata", async () => {
      const expected = { roleId, access: fullProfile };
      client.updateAccessProfile.mockResolvedValue(expected);

      const res = await controller.updateAccessProfile(roleId, fullProfile, req);

      expect(client.updateAccessProfile).toHaveBeenCalledTimes(1);
      expect(client.updateAccessProfile).toHaveBeenCalledWith(
        roleId,
        fullProfile,
        expect.anything(),
      );
      expect(res).toEqual(expected);
    });
  });
});
