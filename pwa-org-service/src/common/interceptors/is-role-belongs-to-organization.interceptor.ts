import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { Observable } from "rxjs";
import { PrismaService } from "../../../../pwa-prisma/src";

@Injectable()
export class IsRoleBelongsToOrganizationInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const rpcContext = context.switchToRpc();
    const data = rpcContext.getData();

    const roleId = data?.roleId;
    const orgId = data?.orgId;

    if (roleId !== undefined && roleId !== null && orgId) {
      const id = typeof roleId === "string" ? parseInt(roleId) : roleId;
      const role = await this.prisma.role.findUnique({
        where: { id },
        select: { orgId: true },
      });

      if (role && role.orgId && role.orgId !== orgId) {
        throw new RpcException({
          code: status.FAILED_PRECONDITION,
          message: `Role "${roleId}" does not belong to organization "${orgId}"`,
        });
      }
    }

    return next.handle();
  }
}
