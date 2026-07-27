import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { join } from "path";
import { Logger } from "@nestjs/common";
import { CloakModule } from "./core/cloak.module";
import helmet from "helmet";

async function bootstrap() {
  const logger = new Logger("Cloak-Service Main");

  const app = await NestFactory.create(CloakModule);
  app.use(helmet());

  const grpcPort = process.env.CLOAK_SERVICE_GRPC_PORT || 50058;
  const grpcUrl = process.env.CLOAK_SERVICE_GRPC_URL || `0.0.0.0:${grpcPort}`;
  const httpPort = process.env.CLOAK_HTTP_PORT || 5100;

  const PROTO_DIR = join(process.env.PROTO_DIR || process.cwd(), "protos");

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: ["cloak.v1", "cloak_config.v1"],
      protoPath: [
        join(PROTO_DIR, "cloak.proto"),
        join(PROTO_DIR, "cloak_config.proto"),
      ],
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
