-- Traffic can arrive without a pixel_id in the URL. Tracking must still record
-- the session and its events (and link them to the PWA) — only the Facebook
-- CAPI send is skipped when there is no pixel. Previously pixel_id was NOT NULL
-- with a required FK, so the very first INSERT into pwa_sessions failed and the
-- whole event chain was silently dropped.
ALTER TABLE "pwa_sessions" ALTER COLUMN "pixel_id" DROP NOT NULL;

ALTER TABLE "event_logs" ALTER COLUMN "pixel_id" DROP NOT NULL;

-- Normalise the empty-string sentinel the tracker used to send.
UPDATE "pwa_sessions" SET "pixel_id" = NULL WHERE "pixel_id" = '';
UPDATE "event_logs" SET "pixel_id" = NULL WHERE "pixel_id" = '';
