import {
  Injectable,
  ExecutionContext,
  CallHandler,
  NestInterceptor,
  Inject,
} from "@nestjs/common";
import { Observable, from } from "rxjs";
import { switchMap } from "rxjs/operators";
import { Reflector } from "@nestjs/core";
import { ENRICH_CRUD_RULES_KEY } from "../decorators/access.decorators";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";
import { SharableEntityRepository } from "../abstracts/sharable-entity.repository";
import { SHARABLE_REPO_TOKEN } from "../abstracts/sharable-entity.repository";

@Injectable()
export class CrudRulesEnrichmentInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @Inject(SHARABLE_REPO_TOKEN)
    private readonly repo: SharableEntityRepository,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== "rpc") return next.handle();

    const enabled = this.reflector.get<boolean>(
      ENRICH_CRUD_RULES_KEY,
      context.getHandler(),
    );
    if (!enabled) return next.handle();

    const ctx = context.switchToRpc();
    const data = ctx.getData();
    const user: UserPayload = ctx.getContext().user || data.user;

    if (!user) return next.handle();

    return next
      .handle()
      .pipe(switchMap((response) => from(this.enrich(response, user))));
  }

  private async enrich(response: any, user: UserPayload): Promise<any> {
    if (!response || typeof response !== "object") return response;

    const items = this.findItems(response);
    if (!items.length) return response;

    const workingObjectIds = [
      ...new Set(
        items.map((item) => item.workingObjectId).filter(Boolean) as string[],
      ),
    ];

    if (!workingObjectIds.length) return response;

    const crudRulesMap = await this.repo.getCrudRulesMap(
      user.id,
      user.scope,
      user.contextId,
      workingObjectIds,
    );

    for (const item of items) {
      if (item.workingObjectId) {
        item.crudRules = crudRulesMap.get(item.workingObjectId) ?? null;
      }
    }

    return response;
  }

  private findItems(response: any): any[] {
    if (response.workingObjectId !== undefined) return [response];

    for (const value of Object.values(response)) {
      if (
        Array.isArray(value) &&
        value.length > 0 &&
        value[0]?.workingObjectId !== undefined
      ) {
        return value;
      }
    }

    return [];
  }
}
