/**
 * Reserved organization that owns the seeded bonus-preset catalog rows.
 *
 * BonusPreset.orgId is not nullable, so the catalog needs an owning
 * organization — but it is infrastructure, not a customer organization, and
 * must stay out of every "all organizations" listing.
 *
 * Kept in sync by hand with pwa-prisma/seed-bonus-templates.js (plain CommonJS,
 * it cannot import this module).
 */
export const BONUS_TEMPLATE_ORGANIZATION_NAME = "__bonus_template_library__";
