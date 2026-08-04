import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import {
  FastifyAdapter,
  NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import multipart from "@fastify/multipart";
import { GrpcErrorInterceptor } from "./common/interceptors/grpc-error.interceptor";
import { WsAdapter } from "@nestjs/platform-ws";

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      trustProxy: true,
      ignoreTrailingSlash: true,
      logger: {
        level: process.env.LOG_LEVEL || 'info',
      },
    }),
    { cors: false },
  );

  await app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024,
    },
  });
  app.setGlobalPrefix("api");
  const config = new DocumentBuilder()
    .setTitle("PWA Gateway API")
    .setVersion("1.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("docs", app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
    }),
  );
  app.useGlobalInterceptors(new GrpcErrorInterceptor());
  app.enableCors({
    origin: process.env.ORIGINS?.split(',') ?? '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
  });
  app.enableShutdownHooks();

  if (process.env.PWA_WS_DEBUG === "true") {
    // Staging-only: /ws/debug-console sink for store-page console output.
    app.useWebSocketAdapter(new WsAdapter(app));
  }

  await app.listen(3000, "0.0.0.0");
  console.log("🚀 Gateway on http://localhost:3000");
}

bootstrap();
