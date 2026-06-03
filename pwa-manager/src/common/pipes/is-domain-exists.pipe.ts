import { ArgumentMetadata, Injectable, PipeTransform } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { PrismaService } from "../../../../pwa-prisma/src";

@Injectable()
export class IsDomainExists implements PipeTransform {
  constructor(private readonly prisma: PrismaService) {}

  async transform(value: any, _metadata: ArgumentMetadata) {
    if (!value) return value;

    const domainId = value?.domainId;
    if (!domainId?.trim()) return value; // service validates presence; pipe only checks existence

    const domain = await this.prisma.domain.findUnique({
      where: { id: domainId },
      select: { id: true, pwaAppId: true },
    });
    if (!domain) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Domain with ID "${domainId}" not found`,
      });
    }
    if (domain.pwaAppId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: `Domain is already bound to another app`,
      });
    }

    return value;
  }
}
