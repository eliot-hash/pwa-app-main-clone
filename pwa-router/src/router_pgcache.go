package main

import (
	"context"
	"database/sql"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// SeoFields holds the SEO / meta fields for a host's PWA, served by /seo-fields.
type SeoFields struct {
	Title string `json:"title"`
	// Always present and non-empty: falls back to the default locale's
	// description when the requested locale has none.
	Description string `json:"description"`
	Subtitle    string `json:"subtitle,omitempty"`
	IconURL     string `json:"iconUrl,omitempty"`
	Locale      string `json:"locale,omitempty"`
}

// lookupSeoFieldsByHostname returns the SEO/meta fields of the PWA bound to the
// given hostname (read-only against the shared DB). Not cached — /seo-fields is
// far lower-frequency than /config routing. The description is locale-aware:
// the content row matching the PWA's main locale, falling back to any.
func lookupSeoFieldsByHostname(ctx context.Context, db *sql.DB, hostname, lang string) (SeoFields, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	// Locale-aware: pick the pwa_contents row matching the requested lang, else
	// the default (is_default), else main_locale. Title/description/icon come
	// from that locale, falling back to the app-level values.
	// Description falls back to the default locale when the requested one has
	// none, so it is never empty (the manifest/SEO consumer relies on it):
	// requested-locale description → any content row with a non-empty
	// description (default, then main_locale) → app-level fallback.
	const q = "SELECT COALESCE(NULLIF(c.title,''), p.name), p.category_subtitle, " +
		"COALESCE(NULLIF(c.icon_url,''), p.icon_url), COALESCE(c.locale, p.main_locale), " +
		"COALESCE(NULLIF(c.description,''), " +
		"(SELECT cd.description FROM pwa_contents cd WHERE cd.pwa_app_id = p.id " +
		"AND COALESCE(cd.description,'') <> '' " +
		"ORDER BY cd.is_default DESC, (cd.locale = p.main_locale) DESC LIMIT 1), " +
		"NULLIF(p.name,''), '') AS description " +
		"FROM pwa_apps p JOIN domains d ON d.pwa_app_id = p.id " +
		"LEFT JOIN LATERAL (SELECT ct.* FROM pwa_contents ct WHERE ct.pwa_app_id = p.id " +
		"ORDER BY (ct.locale = $2) DESC, ct.is_default DESC, (ct.locale = p.main_locale) DESC LIMIT 1) c ON true " +
		"WHERE d.hostname = $1 AND p.is_deleted = false"

	var s SeoFields
	var subtitle, iconURL, locale, description sql.NullString
	err := db.QueryRowContext(ctx, q, hostname, lang).Scan(
		&s.Title, &subtitle, &iconURL, &locale, &description,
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
	return s, true, nil
}
