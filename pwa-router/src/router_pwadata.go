package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

// configCacheKeyPrefix namespaces the per-host PWA config in the shared Redis.
// pwa-manager deletes the same key on update/delete so the cache refreshes.
const configCacheKeyPrefix = "router:config:"

// configCacheKey namespaces per-host AND per-locale (different langs return
// different content). pwa-manager invalidates with the "router:config:<host>:*"
// pattern so every locale variant is dropped on update/delete.
func configCacheKey(host, lang string) string {
	return configCacheKeyPrefix + host + ":" + lang
}

// getPwaConfigJSON resolves a host's full PWA config as JSON for the requested
// locale: Redis first, and on a miss the shared DB (source of truth), caching
// the result back into Redis with the given TTL. Redis is the cache; the DB is
// only the fallback.
func getPwaConfigJSON(ctx context.Context, rdb *redis.Client, db *sql.DB, ttl time.Duration, host, lang, identifier string) ([]byte, bool, error) {
	key := configCacheKey(host, lang)

	if b, err := rdb.Get(ctx, key).Bytes(); err == nil {
		return b, true, nil
	} else if err != redis.Nil {
		log.Printf("[router] redis GET %s failed: %v (falling back to DB)", host, err)
	}

	data, ok, err := lookupPwaDataByHostname(ctx, db, host, lang)
	if err != nil {
		return nil, false, err
	}
	if !ok {
		// Not directly bound — maybe a split domain: pick a member PWA for this
		// visitor deterministically by weight. Cached per host:lang:pwaId so one
		// visitor's variant never leaks to others via the plain host:lang key.
		pwaID, isSplit, serr := resolveSplitPwaID(ctx, db, host, identifier)
		if serr != nil {
			return nil, false, serr
		}
		if !isSplit {
			return nil, false, nil
		}
		key = configCacheKey(host, lang) + ":" + pwaID
		if b, err := rdb.Get(ctx, key).Bytes(); err == nil {
			return b, true, nil
		}
		data, ok, err = lookupPwaDataByAppID(ctx, db, pwaID, host, lang)
		if err != nil {
			return nil, false, err
		}
		if !ok {
			return nil, false, nil
		}
	}

	out, err := json.Marshal(data)
	if err != nil {
		return nil, false, err
	}
	if err := rdb.Set(ctx, key, out, ttl).Err(); err != nil {
		log.Printf("[router] redis SET %s failed: %v", host, err)
	}
	return out, true, nil
}

// PwaData is the full per-host PWA payload served by /config — the dynamic
// equivalent of the old static pwa-data.json the frontend consumes
// (pwa_vite PwaAppData).
type PwaData struct {
	VapidPublicKey    string            `json:"vapidPublicKey"`
	PwaAppID          string            `json:"pwaAppId"`
	DomainID          string            `json:"domainId"`
	Status            string            `json:"status"`
	Lang              string            `json:"lang"`
	DestinationURL    string            `json:"destinationUrl"`
	ProductURL        string            `json:"productUrl"`
	Name              string            `json:"name"`
	Description       string            `json:"description"`
	Author            string            `json:"author"`
	IconURL           string            `json:"iconUrl,omitempty"`
	GalleryURLs       []string          `json:"galleryUrls,omitempty"`
	Rating            string            `json:"rating"`
	AdsText           string            `json:"adsText"`
	Category          string            `json:"category"`
	CategorySubtitle  string            `json:"categorySubtitle"`
	ReviewsCount      int               `json:"reviewsCount"`
	ReviewsCountLabel string            `json:"reviewsCountLabel"`
	AppSize           float64           `json:"appSize"`
	AppSizeLabel      string            `json:"appSizeLabel"`
	InstallCount      int               `json:"installCount"`
	InstallCountLabel string            `json:"installCountLabel"`
	AgeLimit          int               `json:"ageLimit"`
	AgeLimitLabel     string            `json:"ageLimitLabel"`
	Verified          bool              `json:"verified"`
	Geos              []string          `json:"geos,omitempty"`
	Comments          []PwaCommentItem  `json:"comments"`
	Tags              []LabelItem       `json:"tags"`
	Events            []string          `json:"events"`
	EventsProfile     *PwaEventsProfile `json:"eventsProfile,omitempty"`
	Details           *PwaDetails       `json:"details,omitempty"`
	Cloak             *PwaCloak         `json:"cloak,omitempty"`
	Bonus             *PwaBonusData     `json:"bonus,omitempty"`
}

// PwaDetails are the install/manifest details (pwa_details).
type PwaDetails struct {
	PublicName  string          `json:"publicName,omitempty"`
	IconURL     string          `json:"iconUrl,omitempty"`
	LogoURL     string          `json:"logoUrl,omitempty"`
	ThemeColor  string          `json:"themeColor,omitempty"`
	Screenshots json.RawMessage `json:"screenshots,omitempty"`
}

// PwaEventsProfile are the per-PWA event toggles (pwa_events_profile).
type PwaEventsProfile struct {
	ViewContent bool `json:"viewContent"`
	FirstOpen   bool `json:"firstOpen"`
	Reg         bool `json:"reg"`
	Sub         bool `json:"sub"`
	Dep         bool `json:"dep"`
	Redep       bool `json:"redep"`
}

type PwaCommentItem struct {
	Author string `json:"author"`
	Text   string `json:"text"`
	Rating int    `json:"rating"`
	Date   string `json:"date"`
}

type LabelItem struct {
	Text string `json:"text"`
}

type PwaCloak struct {
	ID       string            `json:"id"`
	Name     string            `json:"name"`
	Segments []PwaCloakSegment `json:"segments"`
}

type PwaCloakSegment struct {
	Name string `json:"name"`
	Geo  string `json:"geo"`
}

type PwaBonusData struct {
	GameType  string             `json:"gameType"`
	Mechanics json.RawMessage    `json:"mechanics,omitempty"`
	Content   json.RawMessage    `json:"content,omitempty"`
	Assets    map[string]*string `json:"assets"`
}

// eventTypeToName maps the DB EventType enum to the string events the frontend
// expects (pwa_vite ApplicationEventsType / pwa-data.json "events").
var eventTypeToName = map[string]string{
	"PageView":             "page_view",
	"ViewContent":          "view_content",
	"Lead":                 "lead",
	"CompleteRegistration": "registration",
	"Purchase":             "purchase",
	"Subscribe":            "subscribe",
}

// lookupPwaDataByHostname assembles the full PwaData for a host from the shared
// DB (read-only): the pwa_apps row + its comments, terms, tags, events and
// selected cloak. The description is locale-aware (content row matching the
// PWA's main locale, falling back to any).
func lookupPwaDataByHostname(ctx context.Context, db *sql.DB, hostname, lang string) (PwaData, bool, error) {
	q := pwaDataSelect +
		"FROM pwa_apps p JOIN domains d ON d.pwa_app_id = p.id " +
		pwaDataLateral +
		"WHERE d.hostname = $1 AND p.is_deleted = false"
	return queryPwaData(ctx, db, q, hostname, lang)
}

// lookupPwaDataByAppID serves split domains: the domain row carries no
// pwa_app_id — the split picked a member PWA, and the config is served for
// that PWA on the split's hostname.
func lookupPwaDataByAppID(ctx context.Context, db *sql.DB, pwaAppID, hostname, lang string) (PwaData, bool, error) {
	q := pwaDataSelect +
		"FROM pwa_apps p JOIN domains d ON d.hostname = $3 " +
		pwaDataLateral +
		"WHERE p.id = $1 AND p.is_deleted = false"
	return queryPwaData(ctx, db, q, pwaAppID, lang, hostname)
}

// Content is per-locale: pick the row matching the requested lang, else the
// default, else main_locale. Name/description/author/adsText/icon/gallery come
// from that locale, falling back to the app-level mirror.
const pwaDataLateral = "LEFT JOIN LATERAL (SELECT ct.* FROM pwa_contents ct WHERE ct.pwa_app_id = p.id " +
	"ORDER BY (ct.locale = $2) DESC, ct.is_default DESC, (ct.locale = p.main_locale) DESC LIMIT 1) c ON true "

const pwaDataSelect = "SELECT p.id, d.id, p.status::text, COALESCE(p.main_locale,''), " +
	"COALESCE(p.destination_url,''), COALESCE(p.product_url,''), COALESCE(NULLIF(c.title,''), p.name), " +
	"COALESCE(c.description,'') AS description, " +
	"COALESCE(NULLIF(c.author,''), p.author, ''), " +
	"COALESCE(NULLIF(c.icon_url,''), p.icon_url, ''), " +
	"CASE WHEN array_length(c.gallery_urls, 1) > 0 THEN array_to_json(c.gallery_urls) ELSE array_to_json(p.gallery_urls) END, " +
	"COALESCE(p.rating,''), COALESCE(NULLIF(c.ads_text,''), p.ads_text, ''), COALESCE(p.category,''), COALESCE(p.category_subtitle,''), " +
	"COALESCE(p.reviews_count,0), COALESCE(p.reviews_count_label,''), " +
	"COALESCE(p.app_size,0), COALESCE(p.app_size_label,''), " +
	"COALESCE(p.install_count,0), COALESCE(p.install_count_label,''), " +
	"COALESCE(p.age_limit,0), COALESCE(p.age_limit_label,''), " +
  "COALESCE(p.verified,false), " +
	"COALESCE(p.vapid_public_key,''), array_to_json(p.geos), p.cloak_id, c.id, " +
	"p.bonus_preset_id, c.bonus "

func queryPwaData(ctx context.Context, db *sql.DB, q string, args ...any) (PwaData, bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	var d PwaData
	var galleryJSON, geosJSON []byte
	var cloakID sql.NullString
	var contentID sql.NullString
	var bonusPresetID sql.NullString
	var bonusContentJSON []byte
	err := db.QueryRowContext(ctx, q, args...).Scan(
		&d.PwaAppID, &d.DomainID, &d.Status, &d.Lang,
		&d.DestinationURL, &d.ProductURL, &d.Name, &d.Description,
		&d.Author, &d.IconURL, &galleryJSON,
		&d.Rating, &d.AdsText, &d.Category, &d.CategorySubtitle,
		&d.ReviewsCount, &d.ReviewsCountLabel,
		&d.AppSize, &d.AppSizeLabel,
		&d.InstallCount, &d.InstallCountLabel,
		&d.AgeLimit, &d.AgeLimitLabel,
		&d.Verified,
		&d.VapidPublicKey, &geosJSON, &cloakID, &contentID,
		&bonusPresetID, &bonusContentJSON,
	)
	if err == sql.ErrNoRows {
		return PwaData{}, false, nil
	}
	if err != nil {
		return PwaData{}, false, err
	}
	if len(galleryJSON) > 0 {
		_ = json.Unmarshal(galleryJSON, &d.GalleryURLs)
	}
	if len(geosJSON) > 0 {
		_ = json.Unmarshal(geosJSON, &d.Geos)
	}

	// Comments, tags, events default to non-nil slices so the JSON has
	// [] instead of null (the frontend iterates over them).
	d.Comments = []PwaCommentItem{}
	d.Tags = []LabelItem{}
	d.Events = []string{}

	if err := loadComments(ctx, db, d.PwaAppID, contentID.String, &d); err != nil {
		return PwaData{}, false, err
	}
	if err := loadLabels(ctx, db, "pwa_tags", d.PwaAppID, &d.Tags); err != nil {
		return PwaData{}, false, err
	}
	if err := loadEvents(ctx, db, d.PwaAppID, &d); err != nil {
		return PwaData{}, false, err
	}
	if err := loadEventsProfile(ctx, db, d.PwaAppID, &d); err != nil {
		return PwaData{}, false, err
	}
	if err := loadDetails(ctx, db, d.PwaAppID, &d); err != nil {
		return PwaData{}, false, err
	}
	if cloakID.Valid && cloakID.String != "" {
		if err := loadCloak(ctx, db, cloakID.String, &d); err != nil {
			return PwaData{}, false, err
		}
	}
	if bonusPresetID.Valid && bonusPresetID.String != "" {
		if err := loadBonus(ctx, db, bonusPresetID.String, d.PwaAppID, bonusContentJSON, &d); err != nil {
			return PwaData{}, false, err
		}
	}

	return d, true, nil
}

func loadEventsProfile(ctx context.Context, db *sql.DB, pwaAppID string, d *PwaData) error {
	var ep PwaEventsProfile
	err := db.QueryRowContext(ctx,
		"SELECT view_content, first_open, reg, sub, dep, redep FROM pwa_events_profile WHERE pwa_app_id = $1", pwaAppID).
		Scan(&ep.ViewContent, &ep.FirstOpen, &ep.Reg, &ep.Sub, &ep.Dep, &ep.Redep)
	if err == sql.ErrNoRows {
		return nil
	}
	if err != nil {
		return err
	}
	d.EventsProfile = &ep
	return nil
}

func loadDetails(ctx context.Context, db *sql.DB, pwaAppID string, d *PwaData) error {
	var det PwaDetails
	var screenshots []byte
	err := db.QueryRowContext(ctx,
		"SELECT COALESCE(public_name,''), COALESCE(icon_url,''), COALESCE(logo_url,''), COALESCE(theme_color,''), screenshots "+
			"FROM pwa_details WHERE pwa_app_id = $1", pwaAppID).
		Scan(&det.PublicName, &det.IconURL, &det.LogoURL, &det.ThemeColor, &screenshots)
	if err == sql.ErrNoRows {
		return nil
	}
	if err != nil {
		return err
	}
	if len(screenshots) > 0 {
		det.Screenshots = json.RawMessage(screenshots)
	}
	d.Details = &det
	return nil
}

func loadComments(ctx context.Context, db *sql.DB, pwaAppID, contentID string, d *PwaData) error {
	// Prefer the locale's comments (linked via content_id); fall back to all of
	// the app's comments when the content row has none / is absent.
	query := "SELECT author, text, COALESCE(rating,0), COALESCE(date,'') FROM pwa_comments WHERE pwa_app_id = $1 ORDER BY \"order\" ASC NULLS LAST"
	arg := pwaAppID
	if contentID != "" {
		query = "SELECT author, text, COALESCE(rating,0), COALESCE(date,'') FROM pwa_comments WHERE content_id = $1 ORDER BY \"order\" ASC NULLS LAST"
		arg = contentID
	}
	rows, err := db.QueryContext(ctx, query, arg)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var c PwaCommentItem
		if err := rows.Scan(&c.Author, &c.Text, &c.Rating, &c.Date); err != nil {
			return err
		}
		d.Comments = append(d.Comments, c)
	}
	return rows.Err()
}

func loadLabels(ctx context.Context, db *sql.DB, table, pwaAppID string, out *[]LabelItem) error {
	// table is a trusted constant ("pwa_tags"), never user input.
	rows, err := db.QueryContext(ctx, "SELECT text FROM "+table+" WHERE pwa_app_id = $1", pwaAppID)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var l LabelItem
		if err := rows.Scan(&l.Text); err != nil {
			return err
		}
		*out = append(*out, l)
	}
	return rows.Err()
}

func loadEvents(ctx context.Context, db *sql.DB, pwaAppID string, d *PwaData) error {
	rows, err := db.QueryContext(ctx,
		"SELECT DISTINCT event_type::text FROM pwa_events_config WHERE pwa_app_id = $1 AND event_type IS NOT NULL", pwaAppID)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var et string
		if err := rows.Scan(&et); err != nil {
			return err
		}
		if name, ok := eventTypeToName[et]; ok {
			d.Events = append(d.Events, name)
		} else {
			d.Events = append(d.Events, et)
		}
	}
	return rows.Err()
}

func loadCloak(ctx context.Context, db *sql.DB, cloakID string, d *PwaData) error {
	var c PwaCloak
	c.ID = cloakID
	c.Segments = []PwaCloakSegment{}
	err := db.QueryRowContext(ctx, "SELECT name FROM cloaks WHERE id = $1", cloakID).Scan(&c.Name)
	if err == sql.ErrNoRows {
		return nil // cloak_id dangling — leave cloak unset
	}
	if err != nil {
		return err
	}

	rows, err := db.QueryContext(ctx, "SELECT name, geo FROM cloak_segments WHERE cloak_id = $1", cloakID)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var s PwaCloakSegment
		if err := rows.Scan(&s.Name, &s.Geo); err != nil {
			return err
		}
		c.Segments = append(c.Segments, s)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	d.Cloak = &c
	return nil
}

func loadBonus(ctx context.Context, db *sql.DB, bonusPresetID, pwaAppID string, contentBonusJSON []byte, d *PwaData) error {
	var gameType string
	var assetSlotsJSON []byte
	err := db.QueryRowContext(ctx,
		"SELECT game_type, asset_slots FROM bonus_presets WHERE id = $1 AND is_deleted = false", bonusPresetID).
		Scan(&gameType, &assetSlotsJSON)
	if err == sql.ErrNoRows {
		return nil // dangling id or soft-deleted preset — no bonus rendered
	}
	if err != nil {
		return err
	}

	var presetAssetSlots map[string]*string
	if len(assetSlotsJSON) > 0 {
		if err := json.Unmarshal(assetSlotsJSON, &presetAssetSlots); err != nil {
			return err
		}
	}

	var mechanicsJSON, overridesJSON []byte
	err = db.QueryRowContext(ctx,
		"SELECT config, asset_overrides FROM pwa_bonuses WHERE pwa_app_id = $1", pwaAppID).
		Scan(&mechanicsJSON, &overridesJSON)
	if err != nil && err != sql.ErrNoRows {
		return err
	}
	// sql.ErrNoRows (PwaBonus not upserted yet) leaves mechanics/overrides nil —
	// the frontend game component applies its own defaults; Go never guesses a
	// gameType-specific value here.

	var overrides map[string]struct {
		Source   string `json:"source"`
		URL      string `json:"url"`
		PresetID string `json:"presetId"`
	}
	if len(overridesJSON) > 0 {
		if err := json.Unmarshal(overridesJSON, &overrides); err != nil {
			return err
		}
	}

	assets := make(map[string]*string, len(presetAssetSlots))
	for slot, effective := range presetAssetSlots {
		ov, hasOverride := overrides[slot]
		if !hasOverride {
			assets[slot] = effective
			continue
		}
		switch ov.Source {
		case "custom":
			if ov.URL != "" {
				url := ov.URL
				effective = &url
			}
		case "preset":
			if ov.PresetID != "" {
				var otherGameType string
				var otherSlotsJSON []byte
				serr := db.QueryRowContext(ctx,
					"SELECT game_type, asset_slots FROM bonus_presets WHERE id = $1 AND is_deleted = false", ov.PresetID).
					Scan(&otherGameType, &otherSlotsJSON)
				if serr == nil && otherGameType == gameType && len(otherSlotsJSON) > 0 {
					var otherSlots map[string]*string
					if json.Unmarshal(otherSlotsJSON, &otherSlots) == nil {
						if v, ok := otherSlots[slot]; ok {
							effective = v
						}
					}
				}
			}
		}
		assets[slot] = effective
	}

	bonus := PwaBonusData{GameType: gameType, Assets: assets}
	if len(mechanicsJSON) > 0 {
		bonus.Mechanics = json.RawMessage(mechanicsJSON)
	}
	if len(contentBonusJSON) > 0 {
		bonus.Content = json.RawMessage(contentBonusJSON)
	}
	d.Bonus = &bonus
	return nil
}
