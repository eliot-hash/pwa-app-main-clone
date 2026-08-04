import { Injectable, Logger } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { status } from "@grpc/grpc-js";
import { AiServiceClient } from "./ai-service.client";
import { PwaManagerRepository } from "../core/pwa-manager.repository";
import { UserPayload } from "../../../pwa-shared/src/types/auth/dto/user-payload.dto";

/**
 * Assembled, NOT-yet-persisted listing derived from an ad banner. The frontend
 * shows this in the "AI Create PWA" form for review/edit, then submits a normal
 * CreateApp. Everything here is AI-inferred from the creative except the echoed
 * user inputs (domain / target url / push / cloak).
 */
export interface PwaAppDraft {
  name?: string;
  author?: string;
  category?: string;
  categorySubtitle?: string;
  description?: string;
  adsText?: string;
  /** proto rating is a string (matches CreateApp.rating) */
  rating?: string;
  reviewsCountLabel?: string;
  installCountLabel?: string;
  /** theme colors sampled/inferred from the banner */
  colors?: string[];
  // Echoed user inputs, so the frontend can round-trip straight into CreateApp.
  domainId: string;
  destinationUrl?: string;
  lang?: string;
  pushScenarioId?: string;
  cloakConfigId?: string;
}

export interface DraftAppFromImageResult {
  draft: PwaAppDraft;
  /** icon/screenshots generation — off while Gemini image billing is disabled */
  assetsGenerated: boolean;
}

export interface DraftAppFromImageInput {
  banner: Buffer | Uint8Array;
  mimeType: string;
  domainId: string;
  destinationUrl?: string;
  lang?: string;
  pushScenarioId?: string;
  cloakConfigId?: string;
}

/**
 * Orchestrates image→PWA draft: банер → ai-service vision.extract → зібраний
 * чернетковий лістинг. Свідомо ОКРЕМИЙ сервіс, а не метод PwaManagerCoreService:
 * core-сервіс конструюється позиційно в кількох специфікаціях, а тут потрібна
 * нова залежність (AiServiceClient) — тримаємо її ізольовано.
 */
@Injectable()
export class AiPwaDraftService {
  private readonly logger = new Logger(AiPwaDraftService.name);
  /** генерація ассетів (icon/screenshots) через image.generate — за флагом, off */
  private readonly assetGenEnabled =
    process.env.AI_ASSET_GENERATION_ENABLED === "true";

  constructor(
    private readonly ai: AiServiceClient,
    private readonly repo: PwaManagerRepository,
  ) {}

  async draftFromImage(
    input: DraftAppFromImageInput,
    user: UserPayload,
  ): Promise<DraftAppFromImageResult> {
    if (!input.domainId?.trim()) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "domainId is required",
      });
    }
    const banner = input.banner ? Buffer.from(input.banner) : Buffer.alloc(0);
    if (banner.length === 0) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "banner image is required",
      });
    }
    if (!input.mimeType || !/^image\//i.test(input.mimeType)) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: "mimeType must be an image/* type",
      });
    }

    // tenantId для білінгу ai-service = організація актора (як у createApp).
    const orgId = await this.repo.resolveOrgIdForUser(user.id, user.scope);
    const tenantId = orgId ?? user.orgId ?? user.contextId ?? user.id;
    const lang = input.lang?.trim() || "en";

    const { fields } = await this.ai.extractListing({
      tenantId,
      imageBase64: banner.toString("base64"),
      mimeType: input.mimeType,
      locale: lang,
    });

    if (this.assetGenEnabled) {
      // image.generate (Gemini) заблоковано квотою Free-тарифу — не блокуємо
      // основний флоу, лише лишаємо слід; вмикається окремо за наявності білінгу.
      this.logger.warn(
        "AI_ASSET_GENERATION_ENABLED=true, but icon/screenshot generation is not wired yet (Gemini image billing).",
      );
    }

    const draft = this.assembleDraft(fields, input, lang);
    return { draft, assetsGenerated: false };
  }

  /**
   * Чиста збірка чернетки з полів vision + вводу користувача. Публічна для юніт-
   * тесту: маппінг не потребує ні мережі, ні БД.
   */
  assembleDraft(
    fields: Record<string, unknown>,
    input: DraftAppFromImageInput,
    lang: string,
  ): PwaAppDraft {
    const str = (v: unknown): string | undefined =>
      typeof v === "string" && v.trim() ? v.trim() : undefined;

    const colors = Array.isArray(fields.colors)
      ? fields.colors
          .map((c) => str(c))
          .filter((c): c is string => c !== undefined)
      : undefined;

    const ratingNum = Number(fields.suggestedRating);
    const rating = Number.isFinite(ratingNum)
      ? String(Math.min(5, Math.max(0, ratingNum)))
      : undefined;

    return {
      name: str(fields.name),
      author: str(fields.author),
      category: str(fields.category),
      categorySubtitle: str(fields.categorySubtitle),
      description: str(fields.description),
      adsText: str(fields.adsText),
      rating,
      reviewsCountLabel: str(fields.reviewsCountLabel),
      installCountLabel: str(fields.installCountLabel),
      colors: colors && colors.length ? colors : undefined,
      domainId: input.domainId,
      destinationUrl: input.destinationUrl,
      lang,
      pushScenarioId: input.pushScenarioId,
      cloakConfigId: input.cloakConfigId,
    };
  }
}
