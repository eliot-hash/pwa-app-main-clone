CREATE TABLE "outbox_events" (
  "id"           TEXT        NOT NULL,
  "topic"        TEXT        NOT NULL,
  "payload"      JSONB       NOT NULL,
  "processed_at" TIMESTAMP(3),
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "outbox_events_processed_at_created_at_idx"
  ON "outbox_events"("processed_at", "created_at");
