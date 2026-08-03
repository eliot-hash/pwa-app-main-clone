import { Inject, Injectable, Optional } from "@nestjs/common";
import { AdapterKey, CapabilityId, ImageGenerateInput } from "../contracts";
import { AdapterRegistry } from "../registry/adapter-registry";
import { DEFAULT_ROUTING, RoutingConfig } from "./routing.config";

export const ROUTING_CONFIG = Symbol("ROUTING_CONFIG");

/**
 * Будує ланцюг деградації для задачі: default → fallback[], відфільтрований
 * по caps адаптерів (роутер не відправить запит туди, де опція не
 * підтримується) і по відкритих circuit breaker-ах.
 */
@Injectable()
export class CapabilityRouter {
  constructor(
    private readonly registry: AdapterRegistry,
    @Optional()
    @Inject(ROUTING_CONFIG)
    private readonly config: RoutingConfig = DEFAULT_ROUTING,
  ) {}

  plan(capability: CapabilityId, input: unknown): AdapterKey[] {
    const route = this.config[capability];
    if (!route) throw new Error(`no route configured for ${capability}`);

    let chain = [route.default, ...route.fallback];

    // явне правило (ADR-09) має пріоритет над default
    for (const rule of route.rules ?? []) {
      if (this.matches(rule.when, input)) {
        chain = [rule.use, ...chain.filter((k) => k !== rule.use)];
        break;
      }
    }

    const supported = chain.filter((key) =>
      this.supports(key, capability, input),
    );
    if (supported.length === 0) {
      throw new Error(`no adapter in chain supports request for ${capability}`);
    }
    return supported;
  }

  private matches(when: Record<string, unknown>, input: unknown): boolean {
    const obj = (input ?? {}) as Record<string, unknown>;
    return Object.entries(when).every(([k, v]) => obj[k] === v);
  }

  /** статична перевірка проти caps; динаміку (квоти, breaker) вирішує воркер */
  private supports(
    key: AdapterKey,
    capability: CapabilityId,
    input: unknown,
  ): boolean {
    let adapter;
    try {
      adapter = this.registry.get(key, capability);
    } catch {
      // адаптер з конфігу ще не зареєстрований (немає ключа/ще не реалізований)
      return false;
    }
    if (capability === "image.generate") {
      const req = input as ImageGenerateInput;
      if (
        req.aspectRatio &&
        !(adapter.caps.aspectRatios ?? []).includes(req.aspectRatio)
      ) {
        return false;
      }
      if (req.seed !== undefined && !adapter.caps.seed) return false;
    }
    return true;
  }
}
