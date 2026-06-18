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
import { Observable, lastValueFrom } from "rxjs";
import {
  ACCESS_KEY,
  AccessRequirement,
} from "../../../pwa-shared/src/common/decorators/access.decorator";
import {
  ResourceAccessLevel,
  RESOURCE_ACCESS_WEIGHT,
  ScopeType,
  UserPayload,
  PushScenarioScopeType,
} from "../../../pwa-shared/src";

interface PushScenarioReader {
  GetScenario(data: { id: string }): Observable<{ scopeType?: string } | null>;
}

/**
 * Enforces pushes access on the gateway push scenario endpoints.
 *
 * - Level: the user's `pushesAccess` must meet the level declared via
 *   `@RequireAccess`. SYSTEM is unrestricted; CAMPAIGN always holds Organization.
 * - Global write: creating/editing/deleting a "global" scenario additionally
 *   requires Organization. "Global" comes from the incoming payload
 *   (`scopeType`) or from the scenario already stored under `:id`. Reads
 *   (GET) never escalate — only the declared level is required.
 *
 * Endpoints without `@RequireAccess` (the public subscribe/track/config routes)
 * are left untouched.
 */
@Injectable()
export class PushAccessGuard implements CanActivate, OnModuleInit {
  private svc!: PushScenarioReader;

  constructor(
    private readonly reflector: Reflector,
    @Inject("PUSH_SERVICE") private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<PushScenarioReader>("PushService");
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

    // "global → Organization" applies only to writes (create/update/delete).
    // Reads keep the declared level (Own) even for a global scenario.
    const isWrite = req.method !== "GET";
    const isGlobal =
      isWrite &&
      (req.body?.scopeType === PushScenarioScopeType.GLOBAL ||
        (await this.isExistingGlobal(req.params?.id)));

    if (isGlobal) {
      if (!hasOrganization) {
        throw new ForbiddenException(
          `Access denied. Global push scenarios require pushes >= ${ResourceAccessLevel.Organization}. You have: ${level}`,
        );
      }
      return true;
    }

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

  private async isExistingGlobal(id?: string): Promise<boolean> {
    if (!id) {
      return false;
    }
    try {
      const existing = await lastValueFrom(this.svc.GetScenario({ id }));
      return existing?.scopeType === PushScenarioScopeType.GLOBAL;
    } catch {
      // Scenario does not exist yet (e.g. upsert creating a new set): there is
      // no existing global config to protect.
      return false;
    }
  }
}
