import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { AllowAnonymous } from '../../../pwa-shared/src/modules/auth/decorators/allow-anon.decorator';
import { TelegramAuthService } from './telegram-auth.service';
import { TelegramAuthDto } from '../common/dto/telegram-auth.dto';
import { LinkToUserDto } from '../common/dto/link-to-user.dto';

@Controller()
export class TelegramAuthController {
  constructor(private readonly service: TelegramAuthService) {}

  @AllowAnonymous()
  @GrpcMethod('TelegramService', 'ResolveUser')
  async resolveUser(dto: TelegramAuthDto) {
    return this.service.resolveUser(dto);
  }

  @AllowAnonymous()
  @GrpcMethod('TelegramService', 'LinkToUser')
  async linkToUser(dto: LinkToUserDto) {
    return this.service.linkToUser(dto);
  }
}
