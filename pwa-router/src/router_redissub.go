package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

// routerCacheChannel is the shared Redis pub/sub channel for cache
// invalidation. Must match the channel pwa-manager publishes to
// (RouterCacheInvalidator).
const routerCacheChannel = "router:cache:invalidate"

type cacheEvent struct {
	Hostname string `json:"hostname"`
}

// startRouterCacheSubscriber listens on the shared Redis channel and drops the
// named hostname from the in-memory cache, so the next /config request
// re-fetches it from the DB. This is the instant cross-pod invalidation path —
// no Kafka, only the shared Redis bus.
func startRouterCacheSubscriber(ctx context.Context, rdb *redis.Client, cache *RouterCache) {
	sub := rdb.Subscribe(ctx, routerCacheChannel)
	defer sub.Close()

	ch := sub.Channel()
	log.Printf("[router] subscribed to %s for cache invalidation", routerCacheChannel)

	for {
		select {
		case <-ctx.Done():
			return
		case msg, ok := <-ch:
			if !ok {
				return
			}
			var ev cacheEvent
			if err := json.Unmarshal([]byte(msg.Payload), &ev); err != nil || ev.Hostname == "" {
				continue
			}
			cache.Delete(ev.Hostname)
			log.Printf("[router] cache invalidated for %s", ev.Hostname)
		}
	}
}

// periodicRehydrate fully replaces the in-memory cache from the DB on an
// interval. Redis pub/sub has no replay, so a pod disconnected during a publish
// would miss that invalidation; this bounds the resulting staleness to one
// interval and also picks up config updates.
func periodicRehydrate(ctx context.Context, db *sql.DB, campaignID string, cache *RouterCache, interval time.Duration) {
	if interval <= 0 {
		return
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := LoadRouterCache(ctx, db, campaignID, cache); err != nil {
				log.Printf("[router] periodic rehydrate failed: %v", err)
			}
		}
	}
}
