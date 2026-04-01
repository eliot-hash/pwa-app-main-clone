import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { status } from '@grpc/grpc-js';
import * as crypto from 'crypto';
import { PrismaService } from '../../../pwa-prisma/src/prisma.service';
import { ScopeType } from '../../../pwa-shared/src/types/org/roles/enums/scope.enum';
import { Status } from '@prisma/client';
import { TelegramAuthDto } from '../common/dto/telegram-auth.dto';
import { LinkToUserDto } from '../common/dto/link-to-user.dto';

@Injectable()
export class TelegramAuthService {
  constructor(private readonly prisma: PrismaService) {}

  verifyHash(dto: TelegramAuthDto): void {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      throw new RpcException({ code: status.INTERNAL, message: 'Bot token not configured' });
    }

    const checkData: Record<string, string> = {};
    const fieldMapping: Record<string, string> = {
      authDate: 'auth_date',
      firstName: 'first_name',
      id: 'id',
      lastName: 'last_name',
      photoUrl: 'photo_url',
      username: 'username',
    };

    for (const [camelKey, snakeKey] of Object.entries(fieldMapping)) {
      const val = (dto as any)[camelKey];
      if (val !== undefined && val !== null && val !== '' && val !== 0 && val !== '0') {
        checkData[snakeKey] = String(val);
      }
    }

    const dataCheckString = Object.keys(checkData)
      .sort()
      .map((k) => `${k}=${checkData[k]}`)
      .join('\n');

    const secretKey = crypto.createHash('sha256').update(botToken).digest();
    const hmac = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (hmac !== dto.hash) {
      throw new RpcException({ code: status.UNAUTHENTICATED, message: 'Invalid Telegram hash' });
    }

    const now = Math.floor(Date.now() / 1000);
    if (now - Number(dto.authDate) > 86400) {
      throw new RpcException({ code: status.UNAUTHENTICATED, message: 'Telegram auth data expired' });
    }
  }

  async resolveUser(dto: TelegramAuthDto): Promise<{ userId: string }> {
    this.verifyHash(dto);

    const tgId = BigInt(dto.id);

    let user = await this.prisma.userProfile.findFirst({ where: { tgId } });

    if (user) {
      return { userId: user.id };
    }

    const nameParts = [dto.firstName, dto.lastName]
      .filter((p): p is string => !!p && p.trim() !== '')
      .map((p) => p.trim().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_]/gu, ''))
      .filter((p) => p.length > 0);
    const nameBase = nameParts.length > 0 ? nameParts.join('_') : null;
    const baseUsername = dto.username || nameBase || `tg_${dto.id}`;

    const existingUsername = await this.prisma.userProfile.findUnique({ where: { username: baseUsername } });
    const finalUsername = existingUsername ? `${baseUsername}_${dto.id}` : baseUsername;

    user = await this.prisma.userProfile.create({
      data: {
        username: finalUsername,
        tgId,
        email: null,
        passwordHash: null,
        scope: ScopeType.CAMPAIGN,
        status: Status.active,
      },
    });

    return { userId: user.id };
  }


  async linkToUser(dto: LinkToUserDto): Promise<{ success: boolean; message: string }> {
    this.verifyHash({
      id: dto.tgId,
      firstName: dto.firstName ?? '',
      lastName: dto.lastName,
      username: dto.username,
      photoUrl: dto.photoUrl,
      authDate: dto.authDate,
      hash: dto.hash,
    });

    const tgId = BigInt(dto.tgId);

    // Check if this tgId is already linked to another account
    const existing = await this.prisma.userProfile.findFirst({ where: { tgId } });
    if (existing && existing.id !== dto.userId) {
      throw new RpcException({
        code: status.ALREADY_EXISTS,
        message: 'This Telegram account is already linked to another user',
      });
    }

    if (existing && existing.id === dto.userId) {
      return { success: true, message: 'Telegram is already linked to this account' };
    }

    await this.prisma.userProfile.update({
      where: { id: dto.userId },
      data: { tgId },
    });

    return { success: true, message: 'Telegram linked successfully' };
  }
}
