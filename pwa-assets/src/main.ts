import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { Logger } from "@nestjs/common";
import { join } from "path";
import { AppModule } from "./app.module";

const MAX_MSG = 16 * 1024 * 1024; // allow ~10MB image uploads over gRPC

async function bootstrap() {
  const logger = new Logger("pwa-assets");
  const grpcUrl =
    process.env.ASSETS_SERVICE_GRPC_URL ||
    `0.0.0.0:${process.env.ASSETS_SERVICE_GRPC_PORT || 50062}`;
  const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    AppModule,
    {
      transport: Transport.GRPC,
      options: {
        package: "assets.v1",
        protoPath: join(PROTO_DIR, "assets.proto"),
        url: grpcUrl,
        maxSendMessageLength: MAX_MSG,
        maxReceiveMessageLength: MAX_MSG,
        loader: {
          includeDirs: [PROTO_DIR],
          keepCase: false,
          longs: String,
          enums: String,
          defaults: true,
          oneofs: true,
        },
      },
    },
  );

  await app.listen();
  logger.log(`🚀 pwa-assets (gRPC) listening on ${grpcUrl}`);
}

bootstrap();
