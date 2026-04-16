import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      client: {
        clientId: "pwa-logger",
        brokers: [process.env.KAFKA_BROKERS || "kafka:9092"],
        retry: {
          initialRetryTime: 3000,
          retries: 10,
        },
      },
      consumer: {
        groupId: "pwa-logger-group",
        allowAutoTopicCreation: true,
      },
    },
  });

  await app.startAllMicroservices();
  await app.listen(process.env.PORT || 3003);
}

bootstrap();
