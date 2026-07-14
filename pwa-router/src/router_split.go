package main

import (
	"context"
	"crypto/md5"
	"database/sql"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Split PWA resolution: a split domain fans out to several member PWAs by
// weight ("регтел" style). The pick is DETERMINISTIC per visitor: the same
// identifier always lands on the same PWA, so a user who installs the PWA
// keeps getting the same config.
//
//	position = md5(identifier)[0:8] % totalWeight
//	walk items in stable order, accumulate weights, pick the first item
//	whose cumulative weight exceeds the position.
//
// With weights 34/33/33 this reproduces exactly the regtel 34%/33%/33% split.

type splitItem struct {
	pwaAppID string
	weight   int
}

// userPosition maps an identifier onto [0, mod) deterministically.
func userPosition(identifier string, mod int) int {
	if mod <= 0 {
		return 0
	}
	h := md5.Sum([]byte(identifier))
	numeric, _ := strconv.ParseUint(hex.EncodeToString(h[:])[:8], 16, 64)
	return int(numeric % uint64(mod))
}

// resolveSplitPwaID returns the member PWA chosen for this visitor when the
// host is a split domain. isSplit=false means the host is not a split.
func resolveSplitPwaID(ctx context.Context, db *sql.DB, hostname, identifier string) (string, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	const q = "SELECT si.pwa_app_id, si.weight FROM pwa_splits s " +
		"JOIN domains d ON d.id = s.domain_id " +
		"JOIN pwa_split_items si ON si.split_id = s.id " +
		"JOIN pwa_apps p ON p.id = si.pwa_app_id AND p.is_deleted = false " +
		"WHERE d.hostname = $1 AND s.is_deleted = false " +
		"ORDER BY si.id" // stable order → stable cumulative ranges

	rows, err := db.QueryContext(ctx, q, hostname)
	if err != nil {
		return "", false, err
	}
	defer rows.Close()

	var items []splitItem
	total := 0
	for rows.Next() {
		var it splitItem
		if err := rows.Scan(&it.pwaAppID, &it.weight); err != nil {
			return "", false, err
		}
		if it.weight < 1 {
			it.weight = 1
		}
		items = append(items, it)
		total += it.weight
	}
	if err := rows.Err(); err != nil {
		return "", false, err
	}
	if len(items) == 0 {
		return "", false, nil
	}

	pos := userPosition(identifier, total)
	cumulative := 0
	for _, it := range items {
		cumulative += it.weight
		if pos < cumulative {
			return it.pwaAppID, true, nil
		}
	}
	return items[len(items)-1].pwaAppID, true, nil
}

// splitIdentifier extracts a stable per-visitor identifier from the request:
// explicit uid param (lets the template pin the choice), else the client IP
// (Cloudflare/proxy headers first) + User-Agent.
func splitIdentifier(r *http.Request) string {
	if uid := r.URL.Query().Get("uid"); uid != "" {
		return uid
	}
	ip := r.Header.Get("CF-Connecting-IP")
	if ip == "" {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			ip = strings.TrimSpace(strings.Split(xff, ",")[0])
		}
	}
	if ip == "" {
		ip = r.Header.Get("X-Real-IP")
	}
	if ip == "" {
		ip = r.RemoteAddr
	}
	return ip + "|" + r.Header.Get("User-Agent")
}
