import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { CloakConfigRepository } from "./cloak-config.repository";
import {
  CreateCloakConfigDto,
  UpdateCloakConfigDto,
  UserPayload,
  ScopeType,
} from "@pwa/shared";

@Injectable()
export class CloakConfigService {
  private readonly logger = new Logger(CloakConfigService.name);

  constructor(private readonly repo: CloakConfigRepository) {}

  async create(
    dto: CreateCloakConfigDto & { ownerId?: string },
    user?: UserPayload,
  ) {
    const ctx = await this.repo.resolveCreatorContext(user?.id, user?.scope);
    const config = await this.repo.create(dto, {
      ...ctx,
      ownerId: dto.ownerId || user?.id || null,
    });
    this.logger.log(
      `Cloak config ${config.id} "${config.name}" created (${config.allowedGeos.length} geos)`,
    );
    return this.map(config);
  }

  async findAll(
    filter: { orgId?: string; ownerId?: string },
    user?: UserPayload,
  ) {
    // Non-SYSTEM callers are confined to their organization, resolved the same
    // way as on create so a caller always sees what they just created.
    let orgId: string | undefined;
    if (user && user.scope !== ScopeType.SYSTEM) {
      const ctx = await this.repo.resolveCreatorContext(user.id, user.scope);
      orgId = ctx.orgId ?? undefined;
    } else {
      orgId = filter.orgId || undefined;
    }
    const items = await this.repo.findAll({
      ...(orgId ? { orgId } : {}),
      ...(filter.ownerId ? { ownerId: filter.ownerId } : {}),
    });
    return { items: items.map((c) => this.map(c)), total: items.length };
  }

  async findOne(id: string) {
    const config = await this.repo.findOne(id);
    if (!config) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Cloak config ${id} not found`,
      });
    }
    return this.map(config);
  }

  async update(id: string, dto: UpdateCloakConfigDto) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Cloak config ${id} not found`,
      });
    }
    return this.map(await this.repo.update(id, dto));
  }

  async remove(id: string) {
    const existing = await this.repo.findOne(id);
    if (!existing) {
      throw new RpcException({
        code: status.NOT_FOUND,
        message: `Cloak config ${id} not found`,
      });
    }
    await this.repo.softDelete(id);
    return { success: true };
  }

  private map(c: any) {
    return {
      id: c.id,
      name: c.name,
      allowedGeos: c.allowedGeos ?? [],
      orgId: c.orgId || "",
      ownerId: c.ownerId || "",
      createdAt: c.createdAt?.toISOString?.() ?? "",
      updatedAt: c.updatedAt?.toISOString?.() ?? "",
    };
  }
}
