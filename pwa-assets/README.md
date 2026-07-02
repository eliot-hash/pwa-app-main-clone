# pwa-assets

Image/asset storage microservice. Stores files in a **Backblaze B2** bucket via
its S3-compatible API and serves them through a **Cloudflare CDN**. The API
gateway forwards uploaded files here over **gRPC** (no public HTTP) instead of
writing to local disk.

## API (internal gRPC — `assets.v1.AssetsService`, see `pwa-protos/protos/assets.proto`)

| RPC | Request | Response |
|---|---|---|
| `Upload` | `{ bytes file, string filename }` | `{ string url, string key }` |
| `Remove` | `{ string key }` | `{ bool ok }` |

Images (`jpg/jpeg/png/webp/gif`) are re-encoded to **webp (q80)**; other files
pass through. Objects get `Cache-Control: public, max-age=31536000, immutable`.
The gRPC message limit is raised to 16MB to carry ~10MB uploads.

## Config

See [.env.example](.env.example). All config is env-driven.

## Backblaze B2 + Cloudflare setup (DevOps)

1. **B2 bucket**: create a bucket (e.g. `pwa-assets`). Note its S3 endpoint
   (`https://s3.<region>.backblazeb2.com`) → `B2_ENDPOINT` / `B2_REGION`.
2. **B2 key**: create an **application key restricted to that bucket**
   (read+write). ⚠️ Do **not** use the account Master Application Key. Put it in
   `B2_KEY_ID` / `B2_APPLICATION_KEY`.
3. **Cloudflare CDN**: add a CNAME `cdn.<domain>` →
   `<bucket>.s3.<region>.backblazeb2.com` (or the bucket's friendly host),
   **proxied** (orange cloud). Add a cache rule with a long edge TTL. Set
   `ASSETS_CDN_BASE_URL=https://cdn.<domain>`.
   - If the bucket isn't public, front it with a Cloudflare Worker that signs/
     proxies requests; otherwise make the bucket public-read for the CDN.
4. Objects are then reachable at `https://cdn.<domain>/pwa/<uuid>.webp`.
