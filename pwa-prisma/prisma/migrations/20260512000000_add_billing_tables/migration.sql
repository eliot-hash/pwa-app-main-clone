-- CreateEnum
CREATE TYPE "BalanceOperationType" AS ENUM ('crypto_topup', 'manual_credit', 'manual_debit', 'install_charge', 'domain_purchase', 'refund', 'correction');

-- CreateEnum
CREATE TYPE "OperationStatus" AS ENUM ('pending', 'completed', 'failed', 'reversed');

-- CreateEnum
CREATE TYPE "CryptoPaymentStatus" AS ENUM ('waiting', 'confirming', 'confirmed', 'sending', 'finished', 'partially_paid', 'failed', 'expired');

-- CreateTable
CREATE TABLE "team_balances" (
    "id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,
    "balance" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "balance_operations" (
    "id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,
    "type" "BalanceOperationType" NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "balance_before" DECIMAL(18,8) NOT NULL,
    "balance_after" DECIMAL(18,8) NOT NULL,
    "status" "OperationStatus" NOT NULL DEFAULT 'completed',
    "reference_type" TEXT,
    "reference_id" TEXT,
    "created_by_id" TEXT,
    "reason" TEXT,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "balance_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crypto_payments" (
    "id" TEXT NOT NULL,
    "team_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'nowpayments',
    "network" TEXT NOT NULL DEFAULT 'TRC20',
    "currency" TEXT NOT NULL DEFAULT 'USDT',
    "amount" DECIMAL(18,8) NOT NULL,
    "provider_payment_id" TEXT,
    "wallet_address" TEXT,
    "status" "CryptoPaymentStatus" NOT NULL DEFAULT 'waiting',
    "confirmations" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),

    CONSTRAINT "crypto_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_audit_logs" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "team_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "old_value" JSONB,
    "new_value" JSONB,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "install_cost_config" (
    "id" TEXT NOT NULL,
    "scope_type" TEXT NOT NULL DEFAULT 'global',
    "scope_id" TEXT,
    "cost_per_install" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "updated_at" TIMESTAMP(3) NOT NULL,
    "updated_by_id" TEXT,

    CONSTRAINT "install_cost_config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "team_balances_team_id_key" ON "team_balances"("team_id");

-- CreateIndex
CREATE INDEX "balance_operations_team_id_created_at_idx" ON "balance_operations"("team_id", "created_at");

-- CreateIndex
CREATE INDEX "balance_operations_reference_type_reference_id_idx" ON "balance_operations"("reference_type", "reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "crypto_payments_provider_payment_id_key" ON "crypto_payments"("provider_payment_id");

-- CreateIndex
CREATE INDEX "crypto_payments_team_id_status_idx" ON "crypto_payments"("team_id", "status");

-- CreateIndex
CREATE INDEX "billing_audit_logs_team_id_created_at_idx" ON "billing_audit_logs"("team_id", "created_at");

-- CreateIndex
CREATE INDEX "billing_audit_logs_user_id_created_at_idx" ON "billing_audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "billing_audit_logs_entity_type_entity_id_idx" ON "billing_audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "install_cost_config_scope_type_scope_id_key" ON "install_cost_config"("scope_type", "scope_id");

-- AddForeignKey
ALTER TABLE "team_balances" ADD CONSTRAINT "team_balances_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "balance_operations" ADD CONSTRAINT "balance_operations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crypto_payments" ADD CONSTRAINT "crypto_payments_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed global install cost config (cost = 0 for MVP)
INSERT INTO "install_cost_config" ("id", "scope_type", "scope_id", "cost_per_install", "currency", "updated_at")
VALUES (gen_random_uuid(), 'global', NULL, 0, 'USD', NOW())
ON CONFLICT ("scope_type", "scope_id") DO NOTHING;
