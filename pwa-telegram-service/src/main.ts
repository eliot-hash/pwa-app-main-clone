import { NestFactory } from '@nestjs/core';
import { TelegramServiceModule } from './core/telegram-service.module';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(TelegramServiceModule, {
    transport: Transport.GRPC,
    options: {
      package: 'telegram.v1',
      protoPath: join(process.env.PROTO_DIR || process.cwd(), 'protos', 'telegram.proto'),
      url: process.env.TELEGRAM_SERVICE_GRPC_URL || '0.0.0.0:50060',
      loader: {
        includeDirs: [join(process.env.PROTO_DIR || process.cwd(), 'protos')],
        keepCase: false,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true,
      },
    },
  });

  await app.listen();
}
bootstrap();
