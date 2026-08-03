import { NestFactory } from "@nestjs/core";
import { Transport, MicroserviceOptions } from "@nestjs/microservices";
import { join } from "path";
import { PwaManagerModule } from "./core/pwa-manager.module";
import { useContainer } from "class-validator";
import { ValidationPipe } from "@nestjs/common";
import { StripUserPipe } from "../../pwa-shared/src/common/pipes/strip-user.pipe";

async function bootstrap() {
  const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

  // Hybrid app: supports multiple transports (gRPC + Kafka consumer)
  const app = await NestFactory.create(PwaManagerModule, { bufferLogs: true });

  // gRPC transport — serves requests from api-gateway
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: [
        "pwa_apps_manager.v1",
        "pixel_token.v1",
        "pwa_split.v1",
        "pwa_templates.v1",
        "pwa_bonus.v1",
      ],
      protoPath: [
        join(PROTO_DIR, "pwa-manager", "pwa_apps_manager.proto"),
        join(PROTO_DIR, "pwa-manager", "pixel_token_manager.proto"),
        join(PROTO_DIR, "pwa-manager", "pwa_split.proto"),
        join(PROTO_DIR, "pwa-manager", "pwa_templates.proto"),
        join(PROTO_DIR, "pwa-manager", "pwa_bonus.proto"),
      ],
      url: process.env.PWA_MANAGER_GRPC_URL || "0.0.0.0:50055",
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

  // Kafka consumer transport — receives saga events from domain-manager
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: "pwa-manager-consumer",
        brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
      },
      consumer: {
        groupId: "pwa-manager-saga-consumer-group",
      },
    },
  });

  useContainer(app.select(PwaManagerModule), { fallbackOnErrors: true });
  app.useGlobalPipes(new StripUserPipe());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  await app.startAllMicroservices();
  // No HTTP needed — pwa-manager is gRPC + Kafka only
  await app.init();
}
bootstrap();
