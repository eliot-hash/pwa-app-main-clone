/**
 * Reserved campaign that owns the seeded bonus-preset catalog rows.
 *
 * BonusPreset.campaignId is not nullable, so the catalog needs an owning
 * campaign — but it is infrastructure, not a customer campaign, and must stay
 * out of every "all campaigns" listing.
 *
 * Kept in sync by hand with pwa-prisma/seed-bonus-templates.js (plain CommonJS,
 * it cannot import this module).
 */
export const BONUS_TEMPLATE_CAMPAIGN_NAME = "__bonus_template_library__";
