import { Controller } from "@nestjs/common";
import { GrpcMethod } from "@nestjs/microservices";
import { AssetsService } from "./assets.service";

@Controller()
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @GrpcMethod("AssetsService", "Upload")
  async upload(data: { file: Buffer | Uint8Array; filename: string }) {
    const buffer = Buffer.isBuffer(data.file)
      ? data.file
      : Buffer.from(data.file);
    return this.assets.upload(buffer, data.filename);
  }

  @GrpcMethod("AssetsService", "Remove")
  async remove(data: { key: string }) {
    await this.assets.remove(data.key);
    return { ok: true };
  }
}
