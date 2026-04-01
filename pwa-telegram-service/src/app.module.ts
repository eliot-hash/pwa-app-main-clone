import { Module } from '@nestjs/common';
import { TelegramServiceModule } from './core/telegram-service.module';

@Module({
  imports: [TelegramServiceModule],
})
export class AppModule {}
