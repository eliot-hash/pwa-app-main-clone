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

  // pixelId is a BigInt in the DB; gRPC/JSON can't serialize BigInt, so expose
  // it as a string over the wire.
  private serialize<T extends { pixelId?: bigint | null } | null>(token: T) {
    if (!token) return token;
    return {
      ...token,
      pixelId: token.pixelId != null ? token.pixelId.toString() : null,
    };
  }

  async create(dto: CreatePixelTokenDto, user: UserPayload) {
    const membership = await this.repository.findUserMembership(user.id);

    if (!membership.campaignId && !membership.teamId) {
      throw new RpcException({
        code: 9,
        message: "User does not belong to any campaign or team",
      });
    }

    const created = await this.repository.create({
      ...dto,
      ownerId: user.id,
      campaignId: membership.campaignId || undefined,
      teamId: membership.teamId || undefined,
    });
    return this.serialize(created);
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

    return { pixelTokens: items.map((i) => this.serialize(i)), total };
  }

  async findOne(id: string) {
    return this.serialize(await this.repository.findOne(id));
  }

  async update(dto: UpdatePixelTokenDto) {
    const updated = await this.repository.update({
      id: dto.id,
      pixelId: dto.pixelId ?? undefined,
      token: dto.token || undefined,
      description: dto.description || undefined,
    });
    return this.serialize(updated);
  }

  async remove(id: string) {
    const deleted = await this.repository.delete(id);
    return { success: !!deleted, id: deleted.id };
  }
}
