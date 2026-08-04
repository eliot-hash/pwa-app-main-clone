import { randomUUID } from "crypto";
import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  CapabilityId,
  CapabilityInput,
  CapabilityOutput,
  RateLimitError,
  Usage,
} from "../contracts";
import { AdapterRegistry } from "../registry/adapter-registry";
import { CapabilityRouter } from "../routing/router";
import { USAGE_RECORDER, UsageRecorder } from "../billing/usage.recorder";
import {
  BucketLimits,
  MultiDimBucket,
  estimateTokens,
} from "../quota/multi-bucket";
import { QUOTA_BUCKET, PROVIDER_LIMITS } from "../queue/capability.worker";
import { providerOf } from "../queue/queue-names";

/**
 * Синхронне виконання capability БЕЗ черги — для швидких (<2с) операцій,
 * де фронт чекає результат у тій самій відповіді (ADR-04, режим sync).
 *
 * Свідомо переиспользує ті самі реєстр/роутер/квоти/білінг, що й воркер:
 * прямий шлях не має обходити квоти й облік (інакше два шляхи розійдуться).
 * Відмінність від воркера лише в тому, що тут немає ретраїв, fallback і
 * BullMQ — помилка одразу летить викликачу, який мапить її на HTTP-статус.
 */
@Injectable()
export class InlineExecutor {
  constructor(
    private readonly registry: AdapterRegistry,
    private readonly router: CapabilityRouter,
    @Inject(USAGE_RECORDER) private readonly usage: UsageRecorder,
    @Optional() @Inject(QUOTA_BUCKET) private readonly bucket?: MultiDimBucket,
    @Optional()
    @Inject(PROVIDER_LIMITS)
    private readonly providerLimits: Record<string, BucketLimits> = {},
  ) {}

  async run<C extends CapabilityId>(
    capability: C,
    input: CapabilityInput<C>,
    opts: { tenantId: string; feature?: string; timeoutMs?: number },
  ): Promise<CapabilityOutput<C>> {
    // перший придатний адаптер ланцюга; fallback синхронно не робимо
    const [adapterKey] = this.router.plan(capability, input);
    const adapter = this.registry.get(adapterKey, capability);
    const provider = providerOf(adapterKey);
    const taskId = `sync-${randomUUID()}`;

    let reservedTokens = 0;
    const limits = this.providerLimits[provider];
    if (this.bucket && limits) {
      reservedTokens = estimateTokens(JSON.stringify(input));
      const res = await this.bucket.reserve(provider, limits, reservedTokens);
      if (!res.ok) {
        throw new RateLimitError(
          res.dimension === "rpd" ? "day" : "minute",
          res.retryAfterMs,
          `local bucket exhausted: ${res.dimension}`,
        );
      }
    }

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), opts.timeoutMs ?? 15_000);
    let reported: Partial<Usage> = {};
    try {
      const output = (await adapter.execute(input, {
        taskId,
        tenantId: opts.tenantId,
        attemptNo: 1,
        signal: abort.signal,
        reportUsage: (u) => (reported = { ...reported, ...u }),
      })) as CapabilityOutput<C>;

      const usage: Usage = (output as { usage: Usage }).usage;
      if (this.bucket && reservedTokens > 0) {
        await this.bucket.release(
          provider,
          reservedTokens,
          usage.tokensIn + usage.tokensOut,
        );
      }
      await this.usage.record({
        ...usage,
        tenantId: opts.tenantId,
        taskId,
        attemptNo: 1,
        feature: opts.feature,
        capability,
        provider,
        model: adapter.model,
        sla: "interactive",
        estimated: false,
      });
      return output;
    } catch (e) {
      // облік оцінки при обриві — та сама політика, що у воркері
      if (reported.costUsd || reported.tokensIn || reported.units) {
        await this.usage
          .record({
            tokensIn: reported.tokensIn ?? 0,
            tokensOut: reported.tokensOut ?? 0,
            cachedTokens: reported.cachedTokens ?? 0,
            reasoningTokens: reported.reasoningTokens ?? 0,
            units: reported.units ?? 0,
            costUsd: reported.costUsd ?? 0,
            tenantId: opts.tenantId,
            taskId,
            attemptNo: 1,
            feature: opts.feature,
            capability,
            provider,
            model: adapter.model,
            sla: "interactive",
            estimated: true,
          })
          .catch(() => undefined);
      }
      throw e;
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }
}
