import { Module } from "@nestjs/common";
import { LoggerConsumer } from "./logger.consumer";
import { LoggerRepository } from "./logger.repository";
import { PrismaModule } from "../../../pwa-prisma/src";

@Module({
  imports: [PrismaModule],
  controllers: [LoggerConsumer],
  providers: [LoggerRepository],
})
export class LoggerModule {}
