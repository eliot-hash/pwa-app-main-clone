import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PrismaModule } from '../../../pwa-prisma/src';
import { MonitoringModule } from '../../../pwa-shared/src/modules/monitoring/monitoring.module';

import { TelegramAuthService } from './telegram-auth.service';
import { TelegramAuthController } from './telegram-auth.grpc.controller';
import { TelegramRepository } from './telegram.repository';
import { TelegramSessionService } from '../session/telegram-session.service';
import { TelegramBotApiService } from '../bot/telegram-bot.api.service';
import { RedisProvider } from '../session/redis.provider';

@Module({
  imports: [ConfigModule.forRoot(), MonitoringModule, PrismaModule],
  controllers: [TelegramAuthController],
  providers: [
    TelegramAuthService,
    TelegramRepository,
    TelegramSessionService,
    TelegramBotApiService,
    RedisProvider,
  ],
})
export class TelegramServiceModule {}
