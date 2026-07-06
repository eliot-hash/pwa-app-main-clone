import { Module } from "@nestjs/common";
import { PrismaModule } from "@pwa/prisma";
import { ValidationController } from "./validation.controller";
import { ValidationService } from "./validation.service";
import { GeoDecisionRepository } from "./geo-decision.repository";

@Module({
  imports: [PrismaModule],
  controllers: [ValidationController],
  providers: [ValidationService, GeoDecisionRepository],
  exports: [ValidationService],
})
export class ValidationModule {}
