import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

// Must match routerCacheChannel in the Go router (router_redissub.go).
const ROUTER_CACHE_CHANNEL = "router:cache:invalidate";

// Publishes to the SHARED Redis pub/sub channel that the router pods subscribe
// to — the single link (besides the DB) between the isolated router cluster and
// the rest of the stack. Each router drops the named hostname from its
// in-memory cache on receipt, giving instant cross-pod invalidation on
// delete/unbind instead of waiting for the periodic DB resync.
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
    try {
      await this.redis.publish(
        ROUTER_CACHE_CHANNEL,
        JSON.stringify({ hostname }),
      );
      this.logger.log(`Published router cache invalidation for host ${hostname}`);
    } catch (err: any) {
      this.logger.warn(
        `Failed to publish router cache invalidation for ${hostname}: ${err.message}`,
      );
    }
  }

  async onModuleDestroy() {
    await this.redis.quit().catch(() => {});
  }
}
