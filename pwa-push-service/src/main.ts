import { NestFactory } from "@nestjs/core";
import { AppModule } from "./core/app.module";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { join } from "path";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: ["push.v1", "pwa_push_split.v1"],
      protoPath: [
        join(process.env.PROTO_DIR || process.cwd(), "protos", "push.proto"),
        join(
          process.env.PROTO_DIR || process.cwd(),
          "protos",
          "pwa-manager",
          "pwa_push_split.proto",
        ),
      ],
      url: process.env.PUSH_SERVICE_GRPC_URL || "0.0.0.0:50054",
      loader: {
        includeDirs: [join(process.cwd(), "protos")],
        keepCase: false,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true,
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(process.env.PORT || 4042);
  console.log("Push Service is running on HTTP:4042 (metrics) and gRPC:50054");
}
bootstrap();
