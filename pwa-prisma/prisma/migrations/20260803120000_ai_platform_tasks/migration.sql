-- AI Platform: Task/Attempt (ADR-05, Task ≠ Job).
-- Ідемпотентність API — unique(tenant_id, idempotency_key): подвійний POST
-- повертає наявний task і фізично не породжує другий платний виклик.

CREATE TABLE "ai_tasks" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "sla" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "input_ref" TEXT NOT NULL,
    "result_ref" TEXT,
    "error_code" TEXT,
    "error_message" TEXT,
    "remaining_chain" JSONB NOT NULL DEFAULT '[]',
    "next_attempt_no" INTEGER NOT NULL DEFAULT 1,
    "total_cost_usd" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ai_task_attempts" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "adapter_key" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error_code" TEXT,
    "error_message" TEXT,
    "cost_usd" DECIMAL(18,8) NOT NULL DEFAULT 0,
    "tokens_in" INTEGER NOT NULL DEFAULT 0,
    "tokens_out" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "ai_task_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ai_tasks_tenant_id_idempotency_key_key" ON "ai_tasks"("tenant_id", "idempotency_key");
CREATE INDEX "ai_tasks_tenant_id_status_created_at_idx" ON "ai_tasks"("tenant_id", "status", "created_at");
CREATE UNIQUE INDEX "ai_task_attempts_task_id_no_key" ON "ai_task_attempts"("task_id", "no");

ALTER TABLE "ai_task_attempts" ADD CONSTRAINT "ai_task_attempts_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ai_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
