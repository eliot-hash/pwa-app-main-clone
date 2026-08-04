import { BadRequestException, Injectable } from "@nestjs/common";
import { InlineExecutor } from "../../core/dispatch/inline-executor";

/** Максимальний розмір банера в base64-символах (~4.7 MB бінарних даних). */
const MAX_IMAGE_B64_CHARS = 6_500_000;

/**
 * Схема лістингу — знання платформи, не споживача (ADR-3.1): pwa-manager не
 * складає промпт і не описує поля, він лише шле банер. Тут — рівно ті поля, що
 * фронт "AI Create PWA" обіцяє інферити з креативу.
 */
export const PWA_LISTING_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    author: { type: "string" },
    category: { type: "string" },
    categorySubtitle: { type: "string" },
    description: { type: "string" },
    adsText: { type: "string" },
    colors: { type: "array", items: { type: "string" } },
    suggestedRating: { type: "number" },
    reviewsCountLabel: { type: "string" },
    installCountLabel: { type: "string" },
  },
  required: ["name", "category", "description"],
} as const;

export interface VisionListingResult {
  fields: Record<string, unknown>;
}

/** Модуль бачить InlineExecutor і контракти — і нічого з providers/* (ADR-02). */
@Injectable()
export class VisionService {
  constructor(private readonly inline: InlineExecutor) {}

  /**
   * Синхронно (ADR-04, sync) інферить лістинг PWA з рекламного банера: приймає
   * зображення, віддає нормалізований обʼєкт полів прямо у відповідь — без
   * черги й поллінгу (Gemini flash < ~кілька секунд, вкладається в inline).
   */
  async extractListing(params: {
    tenantId: string;
    imageBase64: string;
    mimeType: string;
    locale?: string;
    instruction?: string;
  }): Promise<VisionListingResult> {
    const imageBase64 = (params.imageBase64 ?? "").trim();
    if (!imageBase64) {
      throw new BadRequestException("imageBase64 is required");
    }
    if (imageBase64.length > MAX_IMAGE_B64_CHARS) {
      throw new BadRequestException("image too large");
    }
    if (!params.mimeType || !/^image\//i.test(params.mimeType)) {
      throw new BadRequestException("mimeType must be an image/* type");
    }

    const out = await this.inline.run(
      "vision.extract",
      {
        imageBase64,
        mimeType: params.mimeType,
        locale: params.locale,
        instruction: params.instruction,
        jsonSchema: PWA_LISTING_SCHEMA as unknown as object,
      },
      { tenantId: params.tenantId, feature: "vision.listing" },
    );

    return { fields: this.normalize(out.fields) };
  }

  /**
   * Постумова модуля: віддаємо тільки очікувані поля у придатних типах.
   * rating затискаємо в [0,5], сміттєві типи відкидаємо — фронт завжди отримує
   * передбачуваний обʼєкт, навіть якщо модель домалювала зайве.
   */
  normalize(raw: Record<string, unknown>): Record<string, unknown> {
    const src = raw ?? {};
    const out: Record<string, unknown> = {};

    const str = (v: unknown): string | undefined =>
      typeof v === "string" && v.trim() ? v.trim() : undefined;

    for (const key of [
      "name",
      "author",
      "category",
      "categorySubtitle",
      "description",
      "adsText",
      "reviewsCountLabel",
      "installCountLabel",
    ]) {
      const v = str(src[key]);
      if (v !== undefined) out[key] = v;
    }

    if (Array.isArray(src.colors)) {
      const colors = src.colors
        .map((c) => str(c))
        .filter((c): c is string => c !== undefined);
      if (colors.length) out.colors = colors;
    }

    const rating = Number(src.suggestedRating);
    if (Number.isFinite(rating)) {
      out.suggestedRating = Math.min(5, Math.max(0, rating));
    }

    return out;
  }
}
