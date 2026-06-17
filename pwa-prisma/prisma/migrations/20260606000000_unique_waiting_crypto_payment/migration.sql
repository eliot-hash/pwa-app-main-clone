CREATE UNIQUE INDEX "crypto_payments_team_waiting_unique"
    ON "crypto_payments" ("team_id")
    WHERE "status" = 'waiting';

-- Baseline repair: campaign_crypto_payments was historically created via `db push`
-- (campaign-billing feature), no migration creates it — on a clean DB the index
-- below fails with 42P01. CREATE IF NOT EXISTS is a no-op on existing DBs.
-- Structure taken from `prisma migrate diff --from-empty` (schema.prisma as the target).
CREATE TABLE IF NOT EXISTS "campaign_crypto_payments" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'nowpayments',
    "network" TEXT NOT NULL DEFAULT 'TRC20',
    "currency" TEXT NOT NULL DEFAULT 'USDT',
    "amount" DECIMAL(18,8) NOT NULL,
    "provider_payment_id" TEXT,
    "wallet_address" TEXT,
    "invoice_url" TEXT,
    "status" "CryptoPaymentStatus" NOT NULL DEFAULT 'waiting',
    "confirmations" INTEGER NOT NULL DEFAULT 0,
    "initiated_by_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),

    CONSTRAINT "campaign_crypto_payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "campaign_crypto_payments_provider_payment_id_key"
    ON "campaign_crypto_payments"("provider_payment_id");
CREATE INDEX IF NOT EXISTS "campaign_crypto_payments_campaign_id_status_idx"
    ON "campaign_crypto_payments"("campaign_id", "status");

-- ADD CONSTRAINT has no IF NOT EXISTS — guarded via pg_constraint (no-op on prod)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_crypto_payments_campaign_id_fkey') THEN
        ALTER TABLE "campaign_crypto_payments"
            ADD CONSTRAINT "campaign_crypto_payments_campaign_id_fkey"
            FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

CREATE UNIQUE INDEX "campaign_crypto_payments_campaign_waiting_unique"
    ON "campaign_crypto_payments" ("campaign_id")
    WHERE "status" = 'waiting';
