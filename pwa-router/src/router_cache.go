package main

import "sync"

// RouteConfig is the per-hostname routing config returned by /config.
type RouteConfig struct {
	Hostname   string   `json:"hostname"`
	PwaAppID   string   `json:"pwaAppId"`
	CampaignID string   `json:"campaignId"`
	DomainID   string   `json:"domainId"`
	Status     string   `json:"status"`
	Geos       []string `json:"geos,omitempty"`
	CloakID    string   `json:"cloakId,omitempty"`
}

// RouterCache is the per-pod in-memory hostname -> RouteConfig cache. Reads are
// served from here (fast, no network hop). Entries are dropped on Redis pub/sub
// invalidation messages and the whole map is periodically replaced from the DB
// (see router_redissub.go).
type RouterCache struct {
	mu     sync.RWMutex
	byHost map[string]RouteConfig
}

func NewRouterCache() *RouterCache {
	return &RouterCache{byHost: make(map[string]RouteConfig)}
}

func (c *RouterCache) Get(hostname string) (RouteConfig, bool) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	cfg, ok := c.byHost[hostname]
	return cfg, ok
}

func (c *RouterCache) Set(hostname string, cfg RouteConfig) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.byHost[hostname] = cfg
}

func (c *RouterCache) Delete(hostname string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.byHost, hostname)
}

// ReplaceAll atomically swaps the entire cache contents — used by the periodic
// DB resync so deleted hostnames (whose pub/sub message a pod may have missed)
// are also dropped, not just added/updated.
func (c *RouterCache) ReplaceAll(byHost map[string]RouteConfig) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.byHost = byHost
}

func (c *RouterCache) Len() int {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return len(c.byHost)
}
