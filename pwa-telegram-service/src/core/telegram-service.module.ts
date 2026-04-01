import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PrismaModule } from '../../../pwa-prisma/src';
import { MonitoringModule } from '../../../pwa-shared/src/modules/monitoring/monitoring.module';

import { TelegramAuthService } from '../telegram-auth/telegram-auth.service';
import { TelegramAuthController } from '../telegram-auth/telegram-auth.controller';

@Module({
  imports: [
    ConfigModule.forRoot(),
    MonitoringModule,
    PrismaModule,
  ],
  controllers: [
    TelegramAuthController,
  ],
  providers: [
    TelegramAuthService,
  ],
})
export class TelegramServiceModule {}
