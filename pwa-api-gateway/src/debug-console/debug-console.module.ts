import { Module } from "@nestjs/common";
import { PrismaModule } from "../../../pwa-prisma/src";
import { DebugConsoleGateway } from "./debug-console.gateway";

@Module({
  imports: [PrismaModule],
  providers: [DebugConsoleGateway],
})
export class DebugConsoleModule {}
