package main

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"net/url"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/caarlos0/env"
	"github.com/redis/go-redis/v9"
)

// normalizeDSN makes a Prisma-style DATABASE_URL (…?schema=public) safe for the
// pgx driver. pgx forwards unknown URL query params to Postgres as startup
// parameters, and "schema" is not a valid one — Postgres rejects the connection
// with `FATAL: unrecognized configuration parameter "schema"`. The whole stack
// standardizes on the Prisma URL, so translate "schema" to the real GUC
// "search_path" instead of requiring a router-specific URL.
func normalizeDSN(dsn string) string {
	u, err := url.Parse(dsn)
	if err != nil {
		return dsn
	}
	q := u.Query()
	if schema := q.Get("schema"); schema != "" {
		q.Del("schema")
		if q.Get("search_path") == "" {
			q.Set("search_path", schema)
		}
		u.RawQuery = q.Encode()
	}
	return u.String()
}

// Config holds the router (config-cache) settings. The router has no build or
// Kafka responsibilities — PWA pages are built and hosted separately. Its only
// links to the rest of the stack are the shared Postgres (source of truth for
// routes) and the shared Redis (cache-invalidation pub/sub).
type Config struct {
	RedisHost     string `env:"REDIS_HOST" envDefault:"localhost"`
	RedisPort     string `env:"REDIS_PORT" envDefault:"6379"`
	RedisPassword string `env:"REDIS_PASSWORD" envDefault:""`

	RouterHTTPAddr string `env:"ROUTER_HTTP_ADDR" envDefault:":8089"`
	DatabaseURL    string `env:"DATABASE_URL"`
	// CampaignID empty = shared router serving every campaign's routes (scaled
	// by load, not sharded by campaign). When set, only that campaign's routes.
	CampaignID         string `env:"CAMPAIGN_ID" envDefault:""`
	CacheResyncSeconds int    `env:"ROUTER_CACHE_RESYNC_SECONDS" envDefault:"60"`
}

func keepAlivePinger(ctx context.Context, rdb *redis.Client) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ticker.C:
			if err := rdb.Ping(ctx).Err(); err != nil {
				log.Printf("[router] keepalive: redis ping failed: %v", err)
				return
			}
		case <-ctx.Done():
			return
		}
	}
}

func main() {
	cfg := Config{}
	if err := env.Parse(&cfg); err != nil {
		log.Fatalf("%+v", err)
	}
	if cfg.DatabaseURL == "" {
		log.Fatal("[router] DATABASE_URL is required")
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	db, err := sql.Open("pgx", normalizeDSN(cfg.DatabaseURL))
	if err != nil {
		log.Fatalf("[router] failed to open database: %v", err)
	}
	defer db.Close()

	rdb := redis.NewClient(&redis.Options{
		Addr:     fmt.Sprintf("%s:%s", cfg.RedisHost, cfg.RedisPort),
		Password: cfg.RedisPassword,
	})
	defer rdb.Close()

	cache := NewRouterCache()

	// Reads are served from the in-memory cache; invalidation arrives instantly
	// over the shared Redis pub/sub bus, with a periodic DB resync as a safety
	// net (Redis pub/sub has no replay).
	go keepAlivePinger(ctx, rdb)
	go startRouterHTTPServer(cfg.RouterHTTPAddr, cache, db)
	go func() {
		if err := LoadRouterCache(ctx, db, cfg.CampaignID, cache); err != nil {
			log.Printf("[router] initial cache hydration failed: %v", err)
		}
	}()
	go startRouterCacheSubscriber(ctx, rdb, cache)
	go periodicRehydrate(ctx, db, cfg.CampaignID, cache, time.Duration(cfg.CacheResyncSeconds)*time.Second)

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	<-sigChan

	log.Println("[router] shutting down...")
	cancel()
	log.Println("[router] shut down gracefully")
}
