import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { Logger } from "@nestjs/common";
import { join } from "path";
import { BillingModule } from "./billing.module";

const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

const bootstrap = async () => {
  const logger = new Logger("BillingService");
  const grpcUrl = process.env.BILLING_SERVICE_GRPC_URL || "0.0.0.0:50061";

  // Hybrid app: gRPC (for api-gateway/domain-manager) + Kafka consumer (for install charges)
  const app = await NestFactory.create(BillingModule, { bufferLogs: true });

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: "billing.v1",
      protoPath: join(PROTO_DIR, "billing.proto"),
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

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: "billing-service-consumer",
        brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
        retry: {
          initialRetryTime: 3000,
          retries: 10,
        },
      },
      consumer: {
        groupId: "billing-service",
        allowAutoTopicCreation: true,
      },
    },
  });

  app.enableShutdownHooks();
  await app.startAllMicroservices();
  await app.init();
  logger.log(`Billing Service listening on gRPC ${grpcUrl} + Kafka consumer`);
};

bootstrap().catch((err) => {
  new Logger("BillingService").error("Fatal startup error", err);
  process.exit(1);
});
