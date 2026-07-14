package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

// requestedLocale resolves the caller's desired content locale: an explicit
// ?lang= query wins, otherwise the primary subtag of the Accept-Language header
// (e.g. "es-ES,es;q=0.9,en;q=0.8" → "es"). Empty means "no preference" — the DB
// pick then falls back to the default translation assigned at creation.
func requestedLocale(r *http.Request) string {
	if l := r.URL.Query().Get("lang"); strings.TrimSpace(l) != "" {
		return normalizeLocale(l)
	}
	al := r.Header.Get("Accept-Language")
	if al == "" {
		return ""
	}
	if i := strings.IndexAny(al, ",;"); i >= 0 {
		al = al[:i]
	}
	return normalizeLocale(al)
}

// normalizeLocale lowercases and strips the region subtag: "pt-BR" → "pt".
func normalizeLocale(l string) string {
	l = strings.ToLower(strings.TrimSpace(l))
	if i := strings.IndexAny(l, "-_"); i >= 0 {
		l = l[:i]
	}
	return l
}

// hostnameRe matches a normal DNS hostname: dot-separated labels of
// alphanumerics/hyphens (no leading/trailing hyphen), at least one dot.
var hostnameRe = regexp.MustCompile(`^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$`)

// validHost rejects anything that isn't a well-formed hostname before it ever
// reaches Redis or the DB. The SQL is already parameterized ($1), so this is
// defense-in-depth: it shrinks the attack surface and drops junk/probe input
// (control chars, quotes, SQL meta-characters) at the edge.
func validHost(host string) bool {
	if len(host) == 0 || len(host) > 253 {
		return false
	}
	return hostnameRe.MatchString(host)
}

// startRouterHTTPServer serves the config-lookup API. /config is served from
// the shared Redis cache, falling back to the DB on a miss (and caching the
// result back into Redis with ttl). There is no in-memory cache and no pub/sub:
// pwa-manager refreshes Redis by deleting the key on config update/delete.
func startRouterHTTPServer(addr string, rdb *redis.Client, ttl time.Duration, db *sql.DB) {
	mux := http.NewServeMux()

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})

	// /seo-fields?host= returns the SEO/meta fields of the host's PWA, straight
	// from the DB (far lower-frequency than /config, so not cached).
	mux.HandleFunc("/seo-fields", func(w http.ResponseWriter, r *http.Request) {
		host := r.URL.Query().Get("host")
		if !validHost(host) {
			http.Error(w, `{"error":"missing or invalid host query param"}`, http.StatusBadRequest)
			return
		}

		seo, ok, err := lookupSeoFieldsByHostname(r.Context(), db, host, requestedLocale(r))
		if err != nil {
			http.Error(w, `{"error":"lookup failed"}`, http.StatusInternalServerError)
			return
		}
		if !ok {
			http.Error(w, `{"error":"not found"}`, http.StatusNotFound)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(seo)
	})

	// /config?host= returns the full PWA payload (the dynamic equivalent of the
	// old static pwa-data.json), Redis-cached with a DB fallback.
	mux.HandleFunc("/config", func(w http.ResponseWriter, r *http.Request) {
		host := r.URL.Query().Get("host")
		if !validHost(host) {
			http.Error(w, `{"error":"missing or invalid host query param"}`, http.StatusBadRequest)
			return
		}

		body, ok, err := getPwaConfigJSON(r.Context(), rdb, db, ttl, host, requestedLocale(r), splitIdentifier(r))
		if err != nil {
			http.Error(w, `{"error":"lookup failed"}`, http.StatusInternalServerError)
			return
		}
		if !ok {
			http.Error(w, `{"error":"not found"}`, http.StatusNotFound)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		w.Write(body)
	})

	log.Printf("[router] HTTP server listening on %s", addr)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatalf("[router] HTTP server failed: %v", err)
	}
}
