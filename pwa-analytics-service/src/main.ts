import { NestFactory } from "@nestjs/core";
import { Transport, MicroserviceOptions } from "@nestjs/microservices";
import { join } from "path";
import { AnalyticsModule } from "./core/analytics.module";

const bootstrap = async () => {
  const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

  const app = await NestFactory.create(AnalyticsModule);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: "analytics.v1",
      protoPath: join(PROTO_DIR, "analytics.proto"),
      url: process.env.ANALYTICS_GRPC_URL || "0.0.0.0:50059",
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
  await app.init();
};
bootstrap();
