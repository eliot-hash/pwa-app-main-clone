import { NestFactory } from "@nestjs/core";
import { AppModule } from "./core/app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const port = process.env.PORT || 4050;
  await app.listen(port);
  console.log(`AI Service is running on HTTP:${port}`);
}
bootstrap();
