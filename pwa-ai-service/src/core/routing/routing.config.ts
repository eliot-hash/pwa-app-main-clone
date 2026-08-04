import { AdapterKey, CapabilityId } from "../contracts";

/**
 * ADR-09: роутинг — дані, не код. Дефолт нижче — конфіг першої ітерації;
 * у проді підвантажується з файлу через AI_ROUTING_CONFIG_PATH без деплою.
 */
export interface RoutingRule {
  /** предикат по плоских полях входу, напр. { aspectRatio: '21:9' } */
  when: Record<string, unknown>;
  use: AdapterKey;
}

export interface CapabilityRoute {
  default: AdapterKey;
  fallback: AdapterKey[];
  rules?: RoutingRule[];
}

export type RoutingConfig = Partial<Record<CapabilityId, CapabilityRoute>>;

export const DEFAULT_ROUTING: RoutingConfig = {
  "image.generate": {
    default: "gemini/image",
    fallback: ["openai/image"],
  },
  "text.generate": {
    default: "openai/text",
    fallback: ["gemini/text"],
  },
  "text.translate": {
    // переклад — тільки deepl; LLM-fallback вимагає окремого адаптера
    // text.translate поверх LLM, а не "openai/text" з іншої capability
    default: "deepl/translate",
    fallback: [],
  },
  "comments.generate": {
    default: "n8n/comments",
    fallback: [],
  },
  "vision.extract": {
    // image→structured-text — тільки Gemini (мультимодальний + structured output)
    default: "gemini/vision",
    fallback: [],
  },
};
