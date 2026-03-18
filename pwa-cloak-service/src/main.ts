import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { Logger } from '@nestjs/common';
import { CloakModule } from './core/cloak.module';
import helmet from 'helmet';

async function bootstrap() {
  const logger = new Logger('Cloak-Service Main');

  const app = await NestFactory.create(CloakModule);
  app.use(helmet());

  const grpcPort = process.env.CLOAK_SERVICE_GRPC_PORT || 50058;
  const grpcUrl = process.env.CLOAK_SERVICE_GRPC_URL || `0.0.0.0:${grpcPort}`;
  const httpPort = process.env.CLOAK_HTTP_PORT || 5100;

  const BASE_PROTO_DIR = process.env.PROTO_DIR || join(process.cwd(), 'node_modules/@pwa/protos');
  const PROTO_DIR = join(BASE_PROTO_DIR, 'protos');

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'cloak.v1',
      protoPath: join(PROTO_DIR, 'cloak.proto'),
      url: grpcUrl,
      loader: {
        includeDirs: [PROTO_DIR],
        keepCase: false,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true,
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(httpPort);

  logger.log(`🚀 Cloak Service (gRPC) is running on: ${grpcUrl}`);
  logger.log(`🚀 Cloak Service (HTTP) is running on: ${httpPort}`);
}
bootstrap();
