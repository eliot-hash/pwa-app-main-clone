import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

// Must match configCacheKeyPrefix in the Go router (router_pwadata.go). The
// router caches each host's /config payload in the shared Redis; deleting the
// key here forces the next /config request to refetch from the DB.
const ROUTER_CONFIG_KEY_PREFIX = "router:config:";

// Refreshes the shared Redis config cache the router reads from. On a PWA
// config update/delete (and domain bind/unbind) we delete the host's cached
// entry so the router serves fresh data on the next request. No pub/sub — a
// direct key delete on the shared Redis, plus the router's TTL as a safety net.
@Injectable()
export class RouterCacheInvalidator implements OnModuleDestroy {
  private readonly logger = new Logger(RouterCacheInvalidator.name);
  private readonly redis: Redis;

  constructor() {
    this.redis = new Redis({
      host: process.env.REDIS_HOST || "redis",
      port: Number(process.env.REDIS_PORT || 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
    this.redis.connect().catch((err) => {
      this.logger.warn(`Redis connect failed: ${err.message}`);
    });
  }

  async invalidateHost(hostname?: string | null): Promise<void> {
    if (!hostname) return;
    // Keys are per-locale ("router:config:<host>:<lang>"), so drop every locale
    // variant for the host via a non-blocking SCAN.
    const pattern = `${ROUTER_CONFIG_KEY_PREFIX}${hostname}:*`;
    try {
      const keys: string[] = [];
      let cursor = "0";
      do {
        const [next, batch] = await this.redis.scan(
          cursor,
          "MATCH",
          pattern,
          "COUNT",
          100,
        );
        cursor = next;
        keys.push(...batch);
      } while (cursor !== "0");

      if (keys.length) await this.redis.del(...keys);
      this.logger.log(
        `Invalidated ${keys.length} router config cache key(s) for host ${hostname}`,
      );
    } catch (err: any) {
      this.logger.warn(
        `Failed to invalidate router config cache for ${hostname}: ${err.message}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => {});
  }
}
