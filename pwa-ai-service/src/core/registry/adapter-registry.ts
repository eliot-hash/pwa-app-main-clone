import { Injectable } from "@nestjs/common";
import { AdapterKey, CapabilityAdapter, CapabilityId } from "../contracts";

/**
 * Реєстр: логічне імʼя → адаптер. Core знає лише контракти й реєстр;
 * модулі не імпортують нічого з providers/* (ADR-02).
 */
@Injectable()
export class AdapterRegistry {
  private readonly adapters = new Map<
    AdapterKey,
    CapabilityAdapter<any, any>
  >();

  register(adapter: CapabilityAdapter<any, any>): void {
    if (this.adapters.has(adapter.key)) {
      throw new Error(`adapter already registered: ${adapter.key}`);
    }
    this.adapters.set(adapter.key, adapter);
  }

  get(key: AdapterKey, capability: CapabilityId): CapabilityAdapter<any, any> {
    const adapter = this.adapters.get(key);
    if (!adapter) throw new Error(`unknown adapter: ${key}`);
    if (adapter.capabilityId !== capability) {
      throw new Error(
        `adapter ${key} serves ${adapter.capabilityId}, not ${capability}`,
      );
    }
    return adapter;
  }

  byCapability(capability: CapabilityId): CapabilityAdapter<any, any>[] {
    return [...this.adapters.values()].filter(
      (a) => a.capabilityId === capability,
    );
  }
}
