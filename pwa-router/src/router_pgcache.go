package main

import (
	"context"
	"database/sql"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// SeoFields holds the SEO / meta fields for a host's PWA, served by /seo-fields.
type SeoFields struct {
	Title       string `json:"title"`
	Description string `json:"description,omitempty"`
	Subtitle    string `json:"subtitle,omitempty"`
	IconURL     string `json:"iconUrl,omitempty"`
	Locale      string `json:"locale,omitempty"`
	Rating      string `json:"rating,omitempty"`
}

// lookupSeoFieldsByHostname returns the SEO/meta fields of the PWA bound to the
// given hostname (read-only against the shared DB). Not cached — /seo-fields is
// far lower-frequency than /config routing. The description is locale-aware:
// the content row matching the PWA's main locale, falling back to any.
func lookupSeoFieldsByHostname(ctx context.Context, db *sql.DB, hostname string) (SeoFields, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	const q = "SELECT p.name, p.category_subtitle, p.icon_url, p.main_locale, p.rating, " +
		"COALESCE(" +
		"(SELECT c.description FROM pwa_contents c WHERE c.pwa_app_id = p.id AND c.locale = p.main_locale LIMIT 1), " +
		"(SELECT c.description FROM pwa_contents c WHERE c.pwa_app_id = p.id LIMIT 1)" +
		") AS description " +
		"FROM pwa_apps p JOIN domains d ON d.pwa_app_id = p.id WHERE d.hostname = $1 AND p.is_deleted = false"

	var s SeoFields
	var subtitle, iconURL, locale, rating, description sql.NullString
	err := db.QueryRowContext(ctx, q, hostname).Scan(
		&s.Title, &subtitle, &iconURL, &locale, &rating, &description,
	)
	if err == sql.ErrNoRows {
		return SeoFields{}, false, nil
	}
	if err != nil {
		return SeoFields{}, false, err
	}

	s.Description = description.String
	s.Subtitle = subtitle.String
	s.IconURL = iconURL.String
	s.Locale = locale.String
	s.Rating = rating.String
	return s, true, nil
}
