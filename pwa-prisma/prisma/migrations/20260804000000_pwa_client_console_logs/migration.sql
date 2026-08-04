-- Debug sink for browser console output streamed from the store page
-- (api-gateway WS endpoint, gated by PWA_WS_DEBUG).

CREATE TABLE "pwa_client_console_logs" (
    "id" TEXT NOT NULL,
    "session_id" TEXT,
    "level" TEXT NOT NULL DEFAULT 'log',
    "output" TEXT NOT NULL,
    "client_ts" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pwa_client_console_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "pwa_client_console_logs_session_id_created_at_idx" ON "pwa_client_console_logs"("session_id", "created_at");
