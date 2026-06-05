CREATE UNIQUE INDEX "crypto_payments_team_waiting_unique"
    ON "crypto_payments" ("team_id")
    WHERE "status" = 'waiting';

CREATE UNIQUE INDEX "campaign_crypto_payments_campaign_waiting_unique"
    ON "campaign_crypto_payments" ("campaign_id")
    WHERE "status" = 'waiting';
