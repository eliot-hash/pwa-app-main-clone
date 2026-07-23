-- Runs AFTER `prisma db push` has created pwa_pixels / event_pixels and dropped
-- the old columns. Fills the new M2M tables from the pre-push snapshots, then
-- drops them. Guarded by snapshot existence so re-runs are a no-op.
DO $$
BEGIN
  IF to_regclass('_mig_pwa_pixels') IS NOT NULL THEN
    INSERT INTO pwa_pixels (id, pwa_app_id, pixel_token_id, created_at)
    SELECT gen_random_uuid()::text, m.pwa_app_id, m.pixel_token_id, now()
    FROM _mig_pwa_pixels m
    WHERE EXISTS (SELECT 1 FROM "pixel-token-manager" pt WHERE pt.id = m.pixel_token_id)
      AND EXISTS (SELECT 1 FROM pwa_apps p WHERE p.id = m.pwa_app_id)
    ON CONFLICT (pwa_app_id, pixel_token_id) DO NOTHING;
    DROP TABLE _mig_pwa_pixels;
  END IF;

  IF to_regclass('_mig_event_pixels') IS NOT NULL THEN
    INSERT INTO event_pixels (id, event_log_id, pixel_token_id, status, response_data, created_at, updated_at)
    SELECT gen_random_uuid()::text, m.event_log_id, m.pixel_token_id,
           m.status::"LogStatus", m.response_data, m.created_at, m.created_at
    FROM _mig_event_pixels m
    WHERE EXISTS (SELECT 1 FROM "pixel-token-manager" pt WHERE pt.id = m.pixel_token_id)
      AND EXISTS (SELECT 1 FROM event_logs el WHERE el.id = m.event_log_id)
    ON CONFLICT (event_log_id, pixel_token_id) DO NOTHING;
    DROP TABLE _mig_event_pixels;
  END IF;
END $$;
