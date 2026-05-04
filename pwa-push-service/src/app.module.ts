import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PushModule } from "./push/push.module";

@Module({
  imports: [ConfigModule.forRoot(), PushModule],
})
export class AppModule {}
