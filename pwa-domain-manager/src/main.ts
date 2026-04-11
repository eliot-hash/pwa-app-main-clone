import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { Logger } from "@nestjs/common";
import { join } from "path";
import { DomainManagerModule } from "./core/domain-manager.module";
import { StripUserPipe } from "../../pwa-shared/src/common/pipes/strip-user.pipe";

const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");
async function bootstrap() {
  const logger = new Logger("DomainService");

  // Hybrid app: gRPC (for api-gateway) + Kafka consumer (for saga events)
  const app = await NestFactory.create(DomainManagerModule, { bufferLogs: true });

  // gRPC transport — serves domain management requests
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: "domain_manager.v1",
      protoPath: join(PROTO_DIR, "domain_manager.proto"),
      url: process.env.PWA_DOMAIN_MANAGER_GRPC_URL || "0.0.0.0:50057",
      loader: {
        includeDirs: [join(PROTO_DIR, "domain_manager.proto")],
        keepCase: false,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true,
      },
    },
  });

  // Kafka consumer transport — receives domain.bind.requested from pwa-manager
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: "domain-manager-consumer",
        brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
        retry: {
          initialRetryTime: 3000,
          retries: 10,
        },
      },
      consumer: {
        groupId: "domain-manager-saga-consumer-group",
        allowAutoTopicCreation: true,
      },
    },
  });

  app.useGlobalPipes(new StripUserPipe());
  app.enableShutdownHooks();
  await app.startAllMicroservices();
  await app.init();
  logger.log("Domain Microservice listening on gRPC :50057 + Kafka consumer");
}

bootstrap();
