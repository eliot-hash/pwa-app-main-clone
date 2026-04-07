import { Injectable } from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../../../pwa-prisma/src/prisma.service';
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum';

@Injectable()
export class TelegramRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByTgId(tgId: bigint) {
    return this.prisma.userProfile.findFirst({ where: { tgId } });
  }

  async findByUsername(username: string) {
    return this.prisma.userProfile.findUnique({ where: { username } });
  }

  async createTelegramUser(data: { username: string; tgId: bigint }) {
    return this.prisma.userProfile.create({
      data: {
        username: data.username,
        tgId: data.tgId,
        email: null,
        passwordHash: null,
        scope: ScopeType.CAMPAIGN,
        status: Status.active,
      },
    });
  }

  async findById(userId: string) {
    return this.prisma.userProfile.findUnique({ where: { id: userId } });
  }

  async linkTgIdToUser(userId: string, tgId: bigint) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data: { tgId },
    });
  }

  async unlinkTgIdFromUser(userId: string) {
    return this.prisma.userProfile.update({
      where: { id: userId },
      data: { tgId: null },
    });
  }
}
