import {
  Injectable,
  ExecutionContext,
  CallHandler,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, throwError, from } from "rxjs";
import { switchMap } from "rxjs/operators";
import { Reflector } from "@nestjs/core";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PrismaService } from "../../../../pwa-prisma/src";
import { WO_ACCESS_KEY } from "../decorators/access.decorators";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";
import { ActionType, ScopeType, WorkingObjectType } from "../../../../pwa-shared/src";

@Injectable()
export class WorkingObjectSharingInterceptor implements NestInterceptor {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== "rpc") return next.handle();

    const metadata = this.reflector.get(WO_ACCESS_KEY, context.getHandler());
    if (!metadata) return next.handle();

    const { entityType, idField, action } = metadata;
    const ctx = context.switchToRpc();
    const data = ctx.getData();
    const user: UserPayload = ctx.getContext().user || data.user;

    const targetId = data ? data[idField] : undefined;

    if (!user) {
      return throwError(
        () =>
          new RpcException({
            code: status.UNAUTHENTICATED,
            message: "User not authenticated",
          }),
      );
    }

    if (!targetId) {
      return throwError(
        () =>
          new RpcException({
            code: status.INVALID_ARGUMENT,
            message: `Missing required field: ${idField}`,
          }),
      );
    }

    if (user.scope === ScopeType.SYSTEM) {
      return next.handle();
    }

    return from(this.validateAccess(user, entityType, targetId, action)).pipe(
      switchMap((result) => {
        if (!result) {
          return throwError(
            () =>
              new RpcException({
                code: status.PERMISSION_DENIED,
                message: `Access denied to this ${entityType}`,
              }),
          );
        }
        data.resolvedAccessProfile = result.accessProfile;
        return next.handle();
      }),
    );
  }

  private async validateAccess(
    user: UserPayload,
    type: WorkingObjectType,
    entityId: string,
    action: ActionType,
  ): Promise<{ accessProfile: any } | null> {
    const workingObjectLink = await this.findWorkingObject(type, entityId);
    if (!workingObjectLink) return null;

    const woId = workingObjectLink.workingObjectId;
    const accessInclude = {
      accessProfile: { include: { crudRules: true } },
    };

    const personalShare = await this.prisma.shareUserProfile.findFirst({
      where: {
        userProfileId: user.id,
        workingObjectId: woId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: accessInclude,
    });

    if (personalShare) {
      if (!this.isActionAllowed(personalShare.accessProfile?.crudRules, action)) return null;
      return { accessProfile: personalShare.accessProfile };
    }

    let roleId: number | null = null;

    if (user.scope === ScopeType.CAMPAIGN && user.contextId) {
      const member = await this.prisma.campaignUser.findFirst({
        where: { userProfileId: user.id, campaignId: user.contextId },
      });
      roleId = member?.roleId ?? null;
    } else if (user.scope === ScopeType.TEAM && user.contextId) {
      const member = await this.prisma.teamUser.findFirst({
        where: { userProfileId: user.id, teamId: user.contextId },
      });
      roleId = member?.roleId ?? null;
    }

    if (roleId) {
      const roleShare = await this.prisma.shareRole.findFirst({
        where: {
          roleId,
          workingObjectId: woId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        include: accessInclude,
      });

      if (roleShare) {
        if (!this.isActionAllowed(roleShare.accessProfile?.crudRules, action)) return null;
        return { accessProfile: roleShare.accessProfile };
      }
    }

    return null;
  }

  private isActionAllowed(
    crudRules: { read: boolean; update: boolean; delete: boolean; create: boolean } | null | undefined,
    action: ActionType,
  ): boolean {
    if (!crudRules) return false;
    switch (action) {
      case ActionType.READ:   return crudRules.read;
      case ActionType.UPDATE: return crudRules.update;
      case ActionType.DELETE: return crudRules.delete;
      case ActionType.CREATE: return crudRules.create;
      default: return false;
    }
  }

  private async findWorkingObject(type: WorkingObjectType, entityId: string) {
    if (type === WorkingObjectType.PWA)
      return this.prisma.workingObjectPwa.findFirst({
        where: { pwaAppId: entityId },
      });
    if (type === WorkingObjectType.PIXEL_TOKEN)
      return this.prisma.workingObjectPixelToken.findFirst({
        where: { pixelTokenId: entityId },
      });
    if (type === WorkingObjectType.TEAM)
      return this.prisma.workingObjectTeam.findFirst({
        where: { teamId: entityId },
      });
    if (type === WorkingObjectType.CAMPAIGN)
      return this.prisma.workingObjectCampaign.findFirst({
        where: { campaignId: entityId },
      });
    return null;
  }
}
