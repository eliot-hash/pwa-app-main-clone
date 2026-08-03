import { randomUUID } from "crypto";
import { ArtifactRef } from "../contracts";

/**
 * ADR-06, правило 4: core зберігає артефакт у власне сховище й віддає СВІЙ ref.
 * Споживач ніколи не бачить провайдерського URL з TTL чи base64.
 */
export interface ArtifactStore {
  putBytes(bytes: Buffer, mimeType: string): Promise<ArtifactRef>;
  putJson(value: unknown): Promise<string>;
  getBytes(ref: string): Promise<Buffer>;
  getJson<T = unknown>(ref: string): Promise<T>;
}

export class InMemoryArtifactStore implements ArtifactStore {
  private readonly blobs = new Map<
    string,
    { bytes: Buffer; mimeType: string }
  >();

  async putBytes(bytes: Buffer, mimeType: string): Promise<ArtifactRef> {
    const ref = `art:${randomUUID()}`;
    this.blobs.set(ref, { bytes, mimeType });
    return { ref, mimeType, sizeBytes: bytes.length };
  }

  async putJson(value: unknown): Promise<string> {
    const { ref } = await this.putBytes(
      Buffer.from(JSON.stringify(value), "utf8"),
      "application/json",
    );
    return ref;
  }

  async getBytes(ref: string): Promise<Buffer> {
    const blob = this.blobs.get(ref);
    if (!blob) throw new Error(`artifact not found: ${ref}`);
    return blob.bytes;
  }

  async getJson<T>(ref: string): Promise<T> {
    return JSON.parse((await this.getBytes(ref)).toString("utf8")) as T;
  }
}
