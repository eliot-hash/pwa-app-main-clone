import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import {
  CreatePixelTokenDto,
  PaginationQueryDto,
  PixelTokenFiltersQueryDto,
  UpdatePixelTokenDto,
} from "../../../pwa-shared/src";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";
import { PixelTokenRepository } from "./pixel-token.repository";

@Injectable()
export class PixelTokenService {
  constructor(private readonly repository: PixelTokenRepository) {}

  async create(dto: CreatePixelTokenDto, user: UserPayload) {
    const membership = await this.repository.findUserMembership(user.id);

    if (!membership.campaignId && !membership.teamId) {
      throw new RpcException({
        code: 9,
        message: "User does not belong to any campaign or team",
      });
    }

    const token = await this.repository.create({
      ...dto,
      ownerId: user.id,
      campaignId: membership.campaignId || undefined,
      teamId: membership.teamId || undefined,
    });

    await this.repository.createWorkingObjectWithShare(token.id, user.id);

    const full = await this.repository.findOne(token.id);
    return {
      ...full,
      workingObjectId: full?.workingObjectLink?.workingObjectId ?? null,
    };
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters: PixelTokenFiltersQueryDto,
    user: UserPayload,
  ) {
    const { items, total } = await this.repository.findAll(
      pagination,
      filters,
      user,
    );

    const workingObjectIds = items
      .map((item) => (item as any).workingObjectLink?.workingObjectId)
      .filter(Boolean) as string[];

    const crudRulesMap = await this.repository.getUserCrudRulesMap(
      user.id,
      user.scope,
      workingObjectIds,
    );

    return {
      pixelTokens: items.map((item) => {
        const workingObjectId = (item as any).workingObjectLink?.workingObjectId ?? null;
        const crudRules = workingObjectId ? crudRulesMap.get(workingObjectId) ?? null : null;
        return { ...item, workingObjectId, crudRules };
      }),
      total,
    };
  }

  async findOne(id: string) {
    return await this.repository.findOne(id);
  }

  async update(dto: UpdatePixelTokenDto) {
    return await this.repository.update({
      id: dto.id,
      token: dto.token,
      description: dto.description,
    });
  }

  async remove(id: string) {
    const deleted = await this.repository.delete(id);
    return { success: !!deleted, id: deleted.id };
  }
}
