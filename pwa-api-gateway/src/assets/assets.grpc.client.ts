import { Inject, Injectable, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { firstValueFrom, Observable } from "rxjs";

interface AssetsService {
  Upload(data: {
    file: Buffer;
    filename: string;
  }): Observable<{ url: string; key: string }>;
  Remove(data: { key: string }): Observable<{ ok: boolean }>;
}

// gRPC client to the pwa-assets microservice. Forwards raw file bytes and
// returns the CDN URL pwa-assets stored them under (Backblaze B2 + Cloudflare).
@Injectable()
export class AssetsGrpcClient implements OnModuleInit {
  private svc!: AssetsService;

  constructor(@Inject("ASSETS_GRPC") private client: ClientGrpc) {}

  onModuleInit() {
    this.svc = this.client.getService<AssetsService>("AssetsService");
  }

  async upload(buffer: Buffer, filename: string): Promise<string> {
    const res = await firstValueFrom(
      this.svc.Upload({ file: buffer, filename }),
    );
    return res.url;
  }

  async remove(key: string): Promise<void> {
    await firstValueFrom(this.svc.Remove({ key }));
  }
}
