import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AssetsModule } from "./assets/assets.module";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), AssetsModule],
})
export class AppModule {}
