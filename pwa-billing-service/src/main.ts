import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { Logger } from "@nestjs/common";
import { join } from "path";
import { BillingModule } from "./billing.module";

const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

const bootstrap = async () => {
  const logger = new Logger("BillingService");
  const grpcUrl = process.env.BILLING_SERVICE_GRPC_URL || "0.0.0.0:50061";

  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    BillingModule,
    {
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
    },
  );

  app.enableShutdownHooks();
  await app.listen();
  logger.log(`Billing Microservice listening on gRPC ${grpcUrl}`);
};

bootstrap().catch((err) => {
  new Logger("BillingService").error("Fatal startup error", err);
  process.exit(1);
});
