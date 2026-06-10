import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable } from "rxjs";
import { RpcException } from "@nestjs/microservices";
import {
  ACCESS_KEY,
  AccessRequirement,
} from "../decorators/access.decorator";
import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import {
  ResourceAccessLevel,
  RESOURCE_ACCESS_WEIGHT,
} from "../../types/org/roles/enums/resource-access-level.enum";
import { ScopeType } from "../../types/org/roles/enums/scope.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";

type AccessKey = keyof UserPayload["access"];

const RESOURCE_ACCESS_KEY: Record<ResourceType, AccessKey> = {
  [ResourceType.PWA]: "pwaAccess",
  [ResourceType.PUSHES]: "pushesAccess",
  [ResourceType.DOMAINS]: "domainsAccess",
  [ResourceType.USERS]: "usersAccess",
  [ResourceType.STATISTICS]: "statisticsAccess",
  [ResourceType.TOKENS]: "tokensAccess",
  [ResourceType.BILLING]: "billingAccess",
};

@Injectable()
export class AccessInterceptor implements NestInterceptor {
  constructor(private reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const requirement = this.reflector.get<AccessRequirement>(
      ACCESS_KEY,
      context.getHandler(),
    );

    if (!requirement) {
      return next.handle();
    }

    const rpcContext = context.switchToRpc();
    const user: UserPayload =
      rpcContext.getContext().user || rpcContext.getData().user;

    if (!user || !user.scope) {
      throw new RpcException({
        code: 16,
        message: "User context missing or unauthenticated",
      });
    }

    // SYSTEM bypasses all level checks; CAMPAIGN implicitly has Organization
    // on every resource (see blueprint 2.4 / 7.1), so it is also skipped.
    if (user.scope === ScopeType.SYSTEM || user.scope === ScopeType.CAMPAIGN) {
      return next.handle();
    }

    const accessKey = RESOURCE_ACCESS_KEY[requirement.resource];
    const userLevel = user.access?.[accessKey] ?? ResourceAccessLevel.None;

    const userWeight = RESOURCE_ACCESS_WEIGHT[userLevel];
    const requiredWeight = RESOURCE_ACCESS_WEIGHT[requirement.minLevel];

    if (userWeight < requiredWeight) {
      throw new RpcException({
        code: 7,
        message: `Access denied. Required ${requirement.resource} >= ${requirement.minLevel}. You have: ${userLevel}`,
      });
    }

    return next.handle();
  }
}
