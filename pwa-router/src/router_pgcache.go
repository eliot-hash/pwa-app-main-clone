package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

func scanRouteConfig(row interface {
	Scan(dest ...interface{}) error
}) (RouteConfig, error) {
	var rc RouteConfig
	var cloakID sql.NullString
	var geosJSON []byte
	err := row.Scan(&rc.Hostname, &rc.PwaAppID, &rc.CampaignID, &rc.Status, &rc.DomainID, &geosJSON, &cloakID)
	if err != nil {
		return rc, err
	}
	if len(geosJSON) > 0 {
		_ = json.Unmarshal(geosJSON, &rc.Geos)
	}
	if cloakID.Valid {
		rc.CloakID = cloakID.String
	}
	return rc, nil
}

// LoadRouterCache (re)builds the in-memory cache from Postgres and atomically
// replaces the cache contents. Read-only against the DB. Used at startup and by
// the periodic resync.
//
// When campaignID is empty the router is shared (scaled by server load, not
// sharded by campaign) and every route is loaded; when set, only that
// campaign's routes are.
func LoadRouterCache(ctx context.Context, db *sql.DB, campaignID string, cache *RouterCache) error {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	var rows *sql.Rows
	var err error
	if campaignID == "" {
		rows, err = db.QueryContext(ctx, fmtQueryAll())
	} else {
		rows, err = db.QueryContext(ctx, fmtQuery("p.campaign_id = $1"), campaignID)
	}
	if err != nil {
		return err
	}
	defer rows.Close()

	fresh := make(map[string]RouteConfig)
	for rows.Next() {
		rc, err := scanRouteConfig(rows)
		if err != nil {
			log.Printf("[router] scan error: %v", err)
			continue
		}
		fresh[rc.Hostname] = rc
	}
	if err := rows.Err(); err != nil {
		return err
	}

	cache.ReplaceAll(fresh)
	scope := "all campaigns"
	if campaignID != "" {
		scope = "campaign " + campaignID
	}
	log.Printf("[router] cache hydrated: %d routes for %s", len(fresh), scope)
	return nil
}

// lookupRouteByHostname fetches a single route config by hostname. Used as the
// /config DB fallback when a hostname misses the Redis cache (cold/expired), so
// the cache self-heals from the shared source of truth.
func lookupRouteByHostname(ctx context.Context, db *sql.DB, hostname string) (RouteConfig, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	query := fmtQuery("d.hostname = $1")
	row := db.QueryRowContext(ctx, query, hostname)
	rc, err := scanRouteConfig(row)
	if err == sql.ErrNoRows {
		return RouteConfig{}, false, nil
	}
	if err != nil {
		return RouteConfig{}, false, err
	}
	return rc, true, nil
}

const routeSelect = "SELECT d.hostname, p.id, p.campaign_id, p.status::text, d.id, array_to_json(p.geos), p.cloak_id FROM pwa_apps p JOIN domains d ON d.pwa_app_id = p.id"

func fmtQuery(where string) string {
	return routeSelect + " WHERE " + where + " AND p.is_deleted = false"
}

// fmtQueryAll loads every (non-deleted) route — used by the shared router.
func fmtQueryAll() string {
	return routeSelect + " WHERE p.is_deleted = false"
}
