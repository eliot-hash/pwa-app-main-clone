import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from "@nestjs/common";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "crypto";
import { extname } from "path";
import sharp from "sharp";

const IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

// B2/CDN hosts are sometimes configured without a scheme (e.g.
// "s3.us-east-005.backblazeb2.com"); the AWS SDK does `new URL(endpoint)` and
// throws "Invalid URL" on those. Default any bare host to https://.
function withScheme(url?: string): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

// Object key prefix — must match the B2 application key's allowed file prefix
// (e.g. a key restricted to "pwaAsset").
const KEY_PREFIX = (process.env.ASSETS_KEY_PREFIX || "pwaAsset").replace(
  /\/+$/,
  "",
);

export interface UploadResult {
  key: string;
  url: string;
}

// Stores assets in a Backblaze B2 bucket via its S3-compatible API and returns a
// Cloudflare-CDN URL. Credentials and bucket/CDN config come only from env —
// never hardcode the B2 key (use a bucket-scoped restricted key, not master).
@Injectable()
export class AssetsService {
  private readonly logger = new Logger(AssetsService.name);
  private readonly s3: S3Client;
  private readonly bucket = process.env.B2_BUCKET || "";
  // Per-environment via the same var: prod secret = https://cdn.pwaservice.space,
  // staging secret = https://cdn.flexpwabeta.space.
  private readonly cdnBase = (
    withScheme(process.env.ASSETS_CDN_BASE_URL) || ""
  ).replace(/\/+$/, "");

  constructor() {
    this.s3 = new S3Client({
      endpoint: withScheme(process.env.B2_ENDPOINT),
      region: process.env.B2_REGION || "us-west-004",
      credentials: {
        accessKeyId: process.env.B2_KEY_ID || "",
        secretAccessKey: process.env.B2_APPLICATION_KEY || "",
      },
      forcePathStyle: true,
    });
  }

  // upload stores a file in B2. Images are re-encoded to webp (quality 80) to
  // match the previous gateway behaviour; other files pass through.
  async upload(buffer: Buffer, originalName: string): Promise<UploadResult> {
    const ext = extname(originalName || "").toLowerCase();
    const isImage = IMAGE_EXTS.includes(ext);

    let body = buffer;
    let contentType = mimeFromExt(ext);
    let key: string;

    if (ext === ".webp") {
      // Catalog artwork is already resized and carefully encoded. Preserve its
      // bytes instead of applying a second lossy WebP pass.
      body = buffer;
      contentType = "image/webp";
      key = `${KEY_PREFIX}/${randomUUID()}.webp`;
    } else if (isImage) {
      try {
        body = await sharp(buffer).webp({ quality: 80 }).toBuffer();
        contentType = "image/webp";
        key = `${KEY_PREFIX}/${randomUUID()}.webp`;
      } catch (e: any) {
        // Never let a broken/incompatible sharp block the upload — store the
        // original bytes so the asset still lands in the bucket.
        this.logger.error(
          `sharp webp conversion failed, storing original: ${e?.message ?? e}`,
        );
        body = buffer;
        contentType = mimeFromExt(ext);
        key = `${KEY_PREFIX}/${randomUUID()}${ext}`;
      }
    } else {
      key = `${KEY_PREFIX}/${randomUUID()}${ext}`;
    }

    try {
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
    } catch (e: any) {
      this.logger.error(`B2 upload failed for ${key}: ${e.message}`);
      throw new InternalServerErrorException("asset upload failed");
    }

    return { key, url: `${this.cdnBase}/${key}` };
  }

  async remove(key: string): Promise<void> {
    try {
      await this.s3.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (e: any) {
      this.logger.warn(`B2 delete failed for ${key}: ${e.message}`);
    }
  }
}

function mimeFromExt(ext: string): string {
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".svg":
      return "image/svg+xml";
    case ".pdf":
      return "application/pdf";
    default:
      return "application/octet-stream";
  }
}
