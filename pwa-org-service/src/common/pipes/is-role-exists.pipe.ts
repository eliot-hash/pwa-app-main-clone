import { ArgumentMetadata, Injectable, PipeTransform } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PrismaService } from "../../../../pwa-prisma/src";

@Injectable()
export class IsRoleExists implements PipeTransform {
  constructor(private readonly prisma: PrismaService) {}

  async transform(value: any, metadata: ArgumentMetadata) {
    if (!value) return value;

    const rawId = value?.roleId ?? value?.id;
    if (rawId !== undefined && rawId !== null) {
      const id = typeof rawId === "string" ? parseInt(rawId) : rawId;
      const role = await this.prisma.role.findUnique({
        where: { id },
      });
      if (!role) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: `Role with ID "${rawId}" not found`,
        });
      }
    }

    return value;
  }
}
