import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  OnModuleInit,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ClientGrpc } from "@nestjs/microservices";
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

/**
 * Enforces pushes access on the gateway push scenario endpoints.
 *
 * Push scenarios are no longer geo/global-scoped — every set is just a config a
 * PWA can select — so the only check is that the user's `pushesAccess` meets the
 * level declared via `@RequireAccess`. SYSTEM is unrestricted; CAMPAIGN always
 * holds Organization. Endpoints without `@RequireAccess` (public subscribe/track/
 * config routes) are left untouched.
 */
@Injectable()
export class PushAccessGuard implements CanActivate, OnModuleInit {
  constructor(
    private readonly reflector: Reflector,
    @Inject("PUSH_SERVICE") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    // No gRPC lookups needed anymore; kept for module wiring compatibility.
  }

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

    const level = user.access?.pushesAccess ?? ResourceAccessLevel.None;
    const hasOrganization =
      user.scope === ScopeType.CAMPAIGN ||
      level === ResourceAccessLevel.Organization;

    if (
      !hasOrganization &&
      RESOURCE_ACCESS_WEIGHT[level] <
        RESOURCE_ACCESS_WEIGHT[requirement.minLevel]
    ) {
      throw new ForbiddenException(
        `Access denied. Required pushes >= ${requirement.minLevel}. You have: ${level}`,
      );
    }

    return true;
  }
}
