package main

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
)

// startRouterHTTPServer serves the per-campaign config-lookup API. Every
// /config request is served from the in-memory cache; on a miss it falls back
// to the DB and populates the cache (self-healing for hosts not yet hydrated).
func startRouterHTTPServer(addr string, cache *RouterCache, db *sql.DB) {
	mux := http.NewServeMux()

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})

	// /seo-fields?host= returns the SEO/meta fields of the host's PWA. Served
	// directly from the DB (lower-frequency than /config routing).
	mux.HandleFunc("/seo-fields", func(w http.ResponseWriter, r *http.Request) {
		host := r.URL.Query().Get("host")
		if host == "" {
			http.Error(w, `{"error":"missing host query param"}`, http.StatusBadRequest)
			return
		}

		seo, ok, err := lookupSeoFieldsByHostname(r.Context(), db, host)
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

	mux.HandleFunc("/config", func(w http.ResponseWriter, r *http.Request) {
		host := r.URL.Query().Get("host")
		if host == "" {
			http.Error(w, `{"error":"missing host query param"}`, http.StatusBadRequest)
			return
		}

		cfg, ok := cache.Get(host)
		if !ok {
			var err error
			cfg, ok, err = lookupRouteByHostname(r.Context(), db, host)
			if err != nil {
				http.Error(w, `{"error":"lookup failed"}`, http.StatusInternalServerError)
				return
			}
			if !ok {
				http.Error(w, `{"error":"not found"}`, http.StatusNotFound)
				return
			}
			cache.Set(host, cfg)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(cfg)
	})

	log.Printf("[router] HTTP server listening on %s", addr)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatalf("[router] HTTP server failed: %v", err)
	}
}
