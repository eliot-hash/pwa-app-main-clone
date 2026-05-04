import { Module } from '@nestjs/common';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { FcmService } from './fcm.service';
import { PushValidatorService } from './validator.service';

@Module({
  controllers: [PushController],
  providers: [PushService, FcmService, PushValidatorService],
})
export class PushModule {}
