import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  ACCESS_KEY,
  AccessRequirement,
} from "../../../pwa-shared/src/common/decorators/access.decorator";
import {
  ResourceAccessLevel,
  RESOURCE_ACCESS_WEIGHT,
  ScopeType,
  UserPayload,
} from "../../../pwa-shared/src";
import { TeamGrpcClient } from "../org/team/team.grpc.client";
import { buildGrpcMetadata } from "./jwt-to-metadata";

/**
 * Enforces billing access on the gateway billing endpoints.
 *
 * Two checks run together:
 *  - Level: the user's `billingAccess` must meet the level declared via
 *    `@RequireAccess`. SYSTEM is unrestricted; CAMPAIGN always holds
 *    Organization.
 *  - Ownership: balances are addressed by `:teamId`/`:orgId` in the path,
 *    which the level check cannot see. A Team-level user may only touch their
 *    own team; an Organization-level user may touch any team/organization within
 *    their own organization.
 *
 * Endpoints without `@RequireAccess` (the SYSTEM-only manual adjustments) are
 * left untouched and gated by their own guard.
 */
@Injectable()
export class BillingAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly teamClient: TeamGrpcClient,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.get<AccessRequirement>(
      ACCESS_KEY,
      ctx.getHandler(),
    );
    if (!requirement) {
      return true;
    }

    const req = ctx.switchToHttp().getRequest();
    const user: UserPayload | undefined = req.user;
    if (!user) {
      throw new ForbiddenException("Unauthenticated");
    }

    if (user.scope === ScopeType.SYSTEM) {
      return true;
    }

    const level = user.access?.billingAccess ?? ResourceAccessLevel.None;
    const hasOrganization =
      user.scope === ScopeType.CAMPAIGN ||
      level === ResourceAccessLevel.Organization;

    if (
      !hasOrganization &&
      RESOURCE_ACCESS_WEIGHT[level] <
        RESOURCE_ACCESS_WEIGHT[requirement.minLevel]
    ) {
      throw new ForbiddenException(
        `Access denied. Required billing >= ${requirement.minLevel}. You have: ${level}`,
      );
    }

    const teamId: string | undefined = req.params?.teamId;
    const orgId: string | undefined = req.params?.orgId;
    const metadata = buildGrpcMetadata(req);

    if (orgId) {
      const userOrganizationId = await this.resolveUserOrganizationId(user, metadata);
      if (!userOrganizationId || orgId !== userOrganizationId) {
        throw new ForbiddenException(
          "Organization does not belong to your organization",
        );
      }
    }

    if (teamId) {
      if (hasOrganization) {
        const userOrganizationId = await this.resolveUserOrganizationId(user, metadata);
        const targetOrganizationId = await this.resolveTeamOrganizationId(
          teamId,
          metadata,
        );
        if (
          !userOrganizationId ||
          !targetOrganizationId ||
          targetOrganizationId !== userOrganizationId
        ) {
          throw new ForbiddenException(
            "Team does not belong to your organization",
          );
        }
      } else if (teamId !== user.contextId) {
        throw new ForbiddenException(
          "You can only access your own team's billing",
        );
      }
    }

    return true;
  }

  private async resolveUserOrganizationId(
    user: UserPayload,
    metadata: ReturnType<typeof buildGrpcMetadata>,
  ): Promise<string | undefined> {
    if (user.scope === ScopeType.CAMPAIGN) {
      return user.contextId;
    }
    if (!user.contextId) {
      return undefined;
    }
    return this.resolveTeamOrganizationId(user.contextId, metadata);
  }

  private async resolveTeamOrganizationId(
    teamId: string,
    metadata: ReturnType<typeof buildGrpcMetadata>,
  ): Promise<string | undefined> {
    try {
      const team = await this.teamClient.findOne(teamId, metadata);
      return team?.orgId;
    } catch {
      // A team that cannot be read (missing or out of reach) is treated as not
      // belonging to the user — fail closed.
      return undefined;
    }
  }
}
