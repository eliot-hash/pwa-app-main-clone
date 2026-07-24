import { ArgumentMetadata, Injectable, PipeTransform } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PrismaService } from "../../../../pwa-prisma/src";

@Injectable()
export class IsOrganizationExists implements PipeTransform {
  constructor(private readonly prisma: PrismaService) {}

  async transform(value: any, metadata: ArgumentMetadata) {
    if (!value) return value;

    const orgId = value?.orgId;
    if (orgId) {
      const organization = await this.prisma.organization.findUnique({
        where: { id: orgId },
      });
      if (!organization) {
        throw new RpcException({
          code: status.NOT_FOUND,
          message: `Organization with ID "${orgId}" not found`,
        });
      }
    }

    return value;
  }
}
