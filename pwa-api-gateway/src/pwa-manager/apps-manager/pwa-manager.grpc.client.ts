import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
} from "../../../../pwa-shared/src";
import { AnalyticsGrpcClient } from "../../analytics/analytics.grpc.client";
import { AssetsGrpcClient } from "../../assets/assets.grpc.client";

interface PwaAppsManagerService {
  CreateApp(data: CreateAppDto, md?: Metadata): Observable<any>;
  CloneApp(
    data: { id: string; domainId: string; name?: string },
    md?: Metadata,
  ): Observable<any>;
  FindOne(data: { appId: string }, md?: Metadata): Observable<any>;
  FindAll(
    data: { pagination: PaginationQueryDto; filters?: PwaAppFiltersQueryDto },
    md?: Metadata,
  ): Observable<any>;
  UpdateApp(
    data: UpdateAppDto & { id: string },
    md?: Metadata,
  ): Observable<any>;
  DeleteApp(data: { id: string }, md?: Metadata): Observable<any>;
  GetStatuses(data: { ids: string[] }, md?: Metadata): Observable<any>;
}

@Injectable()
export class PwaManagerGrpcClient implements OnModuleInit {
  private svc!: PwaAppsManagerService;
  private readonly logger = new Logger(PwaManagerGrpcClient.name);

  constructor(
    @Inject("APPS_MANAGER_GRPC") private client: ClientGrpc,
    private readonly analyticsClient: AnalyticsGrpcClient,
    private readonly assetsClient: AssetsGrpcClient,
  ) {}

  onModuleInit() {
    this.svc = this.client.getService<PwaAppsManagerService>(
      "PwaAppsManagerService",
    );
  }

  async parseMultipart(req: any) {
    const parts = req.parts();
    const dto: any = {};
    const galleryUrls: string[] = [];
    const fileParts: { fieldname: string; filename: string; buffer: Buffer }[] =
      [];
    // Existing per-locale image URLs re-sent as text (not re-uploaded), e.g. on
    // update: translations[N][icon]=<url> / translations[N][gallery]=<url>. The
    // gallery field can repeat, so collect it into an array instead of letting
    // dto[...] overwrite. These merge with uploaded files in formatDto.
    const translationUrls: Record<
      number,
      { iconUrl?: string; galleryUrls: string[] }
    > = {};
    const translationTextRe = /^translations\[(\d+)\]\[(icon|gallery)\]$/;

    // Pass 1: consume the entire multipart stream without any heavy async ops.
    // Sharp/writeFile inside the loop delays iterator advancement and causes
    // @fastify/multipart to drop subsequent text fields (e.g. domainId).
    for await (const part of parts) {
      if (part.file) {
        let buffer: Buffer;
        try {
          buffer = await part.toBuffer();
        } catch (e: any) {
          this.logger.warn(
            `Error reading file "${part.fieldname}": ${e.message}`,
          );
          continue;
        }
        if (buffer.length > 0 && part.filename) {
          fileParts.push({
            fieldname: part.fieldname,
            filename: part.filename,
            buffer,
          });
        }
      } else {
        const tm = translationTextRe.exec(part.fieldname);
        if (tm) {
          const i = Number(tm[1]);
          const val = part.value;
          if (typeof val === "string" && val.trim()) {
            translationUrls[i] ??= { galleryUrls: [] };
            if (tm[2] === "icon") translationUrls[i].iconUrl = val.trim();
            else translationUrls[i].galleryUrls.push(val.trim());
          }
        } else {
          dto[part.fieldname] = part.value;
        }
      }
    }

    this.logger.log(
      `parseMultipart done: dto.domainId="${dto.domainId}", keys=[${Object.keys(dto).join(",")}]`,
    );

    // Pass 2: upload to pwa-assets (B2 + Cloudflare CDN) — after the stream is
    // fully consumed. pwa-assets does the webp processing and returns a CDN URL.
    // Files are named translations[N][icon] / translations[N][gallery]; the old
    // top-level icon/gallery names are still accepted as a fallback.
    const translationFiles: Record<
      number,
      { iconUrl?: string; galleryUrls: string[] }
    > = {};
    const idxRe = /^translations\[(\d+)\]\[(icon|gallery)\]$/;
    // Bonus Design-tab per-slot overrides: payload.append(`bonus[assetOverrides]
    // [${slot}][file]`, file) — same bracket-indexed convention as translations
    // above, one file per slot, keyed by slot name (not an index).
    const bonusOverrideRe = /^bonus\[assetOverrides\]\[([^\]]+)\]\[file\]$/;
    const bonusAssetOverrideFiles: Record<string, string> = {};

    for (const { fieldname, filename, buffer } of fileParts) {
      try {
        const url = await this.assetsClient.upload(buffer, filename);
        const translationMatch = fieldname.match(idxRe);
        const bonusMatch = fieldname.match(bonusOverrideRe);
        if (translationMatch) {
          const i = Number(translationMatch[1]);
          translationFiles[i] ??= { galleryUrls: [] };
          if (translationMatch[2] === "icon") translationFiles[i].iconUrl = url;
          else translationFiles[i].galleryUrls.push(url);
        } else if (bonusMatch) {
          bonusAssetOverrideFiles[bonusMatch[1]] = url;
        } else if (fieldname === "icon") {
          dto.iconUrl = url;
        } else if (fieldname === "gallery") {
          galleryUrls.push(url);
        }
      } catch (e: any) {
        this.logger.warn(`Skipping file "${fieldname}": ${e.message}`);
      }
    }

    // Diagnostic: what did the per-locale uploads actually resolve to? An empty
    // map here (with files present) means the assets round-trip failed above.
    this.logger.log(
      `parseMultipart uploads: fileParts=${fileParts.length}, translationFiles=${JSON.stringify(translationFiles)}, topLevelGallery=${galleryUrls.length}`,
    );

    return { dto, galleryUrls, translationFiles, translationUrls, bonusAssetOverrideFiles };
  }

  /**
   * Reorders the uploaded gallery URLs by the optional `galleryOrder` hint.
   * `galleryOrder` is a JSON array of numbers, parallel to the gallery files in
   * the order they were appended to the form-data — each number is the desired
   * sort position of that file. When it's missing or malformed we fall back to
   * the upload order (the order the files arrived in).
   */
  private orderGalleryUrls(urls: string[], rawOrder: unknown): string[] {
    let order: unknown = rawOrder;
    if (typeof rawOrder === "string") {
      try {
        order = JSON.parse(rawOrder);
      } catch {
        return urls;
      }
    }
    if (!Array.isArray(order) || order.length !== urls.length) {
      return urls;
    }
    return urls
      .map((url, index) => ({ url, order: Number(order[index]) }))
      .sort((a, b) => a.order - b.order)
      .map(({ url }) => url);
  }

  formatDto(
    dto: any,
    galleryUrls: string[],
    translationFiles: Record<
      number,
      { iconUrl?: string; galleryUrls: string[] }
    > = {},
    translationUrls: Record<
      number,
      { iconUrl?: string; galleryUrls: string[] }
    > = {},
    bonusAssetOverrideFiles: Record<string, string> = {},
  ): any {
    const numericFields = [
      "reviewsCount",
      "appSize",
      "installCount",
      "ageLimit",
      "rating",
      "commentGenerationN",
      "commentGenerationRating",
    ];
    const jsonFields = ["comments", "tags", "translations"];
    const booleanFields = ["verified"];

    if (galleryUrls.length > 0) {
      dto.galleryUrls = this.orderGalleryUrls(galleryUrls, dto.galleryOrder);
    }
    // galleryOrder is a transport-only hint; never forward it to the manager.
    delete dto.galleryOrder;

    for (const field of numericFields) {
      if (dto[field] !== undefined && dto[field] !== "") {
        dto[field] = Number(dto[field]) || 0;
      }
    }

    for (const field of booleanFields) {
      if (dto[field] !== undefined && dto[field] !== "") {
        dto[field] = dto[field] === true || dto[field] === "true";
      }
    }

    for (const field of jsonFields) {
      if (typeof dto[field] === "string") {
        try {
          dto[field] = JSON.parse(dto[field]);
        } catch (e: any) {
          console.log(`Failed to parse JSON for ${field}:`, e.message);
          dto[field] = [];
        }
      }
    }

    // bonus is an object (PwaBonus upsert payload), not an array — parsed
    // separately from jsonFields above so a bad/missing value falls back to
    // undefined (field omitted) instead of jsonFields' array default [].
    if (typeof dto.bonus === "string") {
      try {
        dto.bonus = JSON.parse(dto.bonus);
      } catch (e: any) {
        console.log(`Failed to parse JSON for bonus:`, e.message);
        dto.bonus = undefined;
      }
    }

    // Design-tab per-slot file uploads win over whatever assetOverrides the
    // bonus JSON already carried for that slot (freshly uploaded file always
    // replaces a stale/omitted value, same "upload wins" rule as icon/gallery).
    if (Object.keys(bonusAssetOverrideFiles).length > 0) {
      const bonus = typeof dto.bonus === "object" && dto.bonus !== null ? dto.bonus : {};
      const assetOverrides = { ...(bonus.assetOverrides ?? {}) };
      for (const [slot, url] of Object.entries(bonusAssetOverrideFiles)) {
        assetOverrides[slot] = { source: "custom", url };
      }
      dto.bonus = { ...bonus, assetOverrides };
    }

    const coerceComments = (comments: any) =>
      Array.isArray(comments)
        ? comments.map((c: any) => ({
            ...c,
            rating:
              c.rating !== undefined && c.rating !== null && c.rating !== ""
                ? Number(c.rating)
                : undefined,
          }))
        : comments;

    // Merge per-locale images into each translation + coerce comments. For each
    // locale an icon/gallery may come as a freshly uploaded file, or as an
    // existing URL re-sent as text (update flow). Uploaded file wins; otherwise
    // fall back to the re-sent URL, then to whatever the JSON already carried.
    if (Array.isArray(dto.translations)) {
      dto.translations = dto.translations.map((t: any, i: number) => {
        const files = translationFiles[i];
        const urls = translationUrls[i];
        const gallery = [
          ...(files?.galleryUrls ?? []),
          ...(urls?.galleryUrls ?? []),
        ];
        return {
          ...t,
          iconUrl: files?.iconUrl ?? urls?.iconUrl ?? t.iconUrl,
          galleryUrls: gallery.length ? gallery : t.galleryUrls,
          comments: coerceComments(t.comments),
        };
      });
    }

    // Legacy top-level comments (kept for backward compatibility).
    if (Array.isArray(dto.comments)) {
      dto.comments = coerceComments(dto.comments);
    }

    if (typeof dto.events === "string") {
      if (dto.events.startsWith("[") && dto.events.endsWith("]")) {
        try {
          dto.events = JSON.parse(dto.events);
        } catch (e) {
          dto.events = [];
        }
      } else {
        dto.events = dto.events
          .split(",")
          .map((e: string) => e.trim())
          .filter(Boolean);
      }
    } else if (!dto.events) {
      dto.events = [];
    }

    if (typeof dto.geos === "string") {
      if (dto.geos.startsWith("[") && dto.geos.endsWith("]")) {
        try {
          dto.geos = JSON.parse(dto.geos);
        } catch (e) {
          dto.geos = [];
        }
      } else {
        dto.geos = dto.geos
          .split(",")
          .map((g: string) => g.trim())
          .filter(Boolean);
      }
    } else if (!dto.geos) {
      dto.geos = [];
    }

    // pixelIds arrive as a JSON string or CSV over multipart (Advanced →
    // Tracking Events). Only normalize when present so partial updates that omit
    // the field don't reset the PWA's pixel set to [].
    if (typeof dto.pixelIds === "string") {
      const raw = dto.pixelIds.trim();
      if (raw.startsWith("[") && raw.endsWith("]")) {
        try {
          dto.pixelIds = JSON.parse(raw);
        } catch (e) {
          dto.pixelIds = [];
        }
      } else {
        dto.pixelIds = raw
          .split(",")
          .map((p: string) => p.trim())
          .filter(Boolean);
      }
    }

    if (dto.events.length === 0) {
      dto.events = ["reg", "dep", "sub", "redep"];
    }

    return dto;
  }

  async createApp(dto: CreateAppDto, metadata?: Metadata) {
    // proto `rating` is a string; the payload may send a number (e.g. 4.7).
    const payload: any = { ...dto };
    if (payload.rating !== undefined && payload.rating !== null) {
      payload.rating = String(payload.rating);
    }
    // Diagnostic: confirm per-locale image URLs are attached before the gRPC send.
    this.logger.log(
      `CreateApp → translations icons=${JSON.stringify(
        (payload.translations || []).map((t: any) => ({
          lang: t.language,
          icon: t.iconUrl || "",
          gallery: (t.galleryUrls || []).length,
        })),
      )}`,
    );
    return await lastValueFrom(this.svc.CreateApp(payload, metadata));
  }

  async cloneApp(
    id: string,
    domainId: string,
    name: string | undefined,
    metadata?: Metadata,
  ) {
    return await lastValueFrom(
      this.svc.CloneApp({ id, domainId, ...(name ? { name } : {}) }, metadata),
    );
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ appId: id }, metadata));
  }

  async findAll(
    pagination: PaginationQueryDto,
    filters?: PwaAppFiltersQueryDto,
    metadata?: Metadata,
  ) {
    const { from: rawFrom, to: rawTo, ...appFilters } = filters ?? {};
    // The PWA list shows all-time per-app stats when the client sends no date
    // range. Pass an explicit window instead of leaving from/to undefined: the
    // ranged batch-analytics path is the one that reliably returns data, while
    // the no-range path yields zeros for every app.
    const from = rawFrom ?? "1970-01-01";
    const to = rawTo ?? new Date().toISOString().slice(0, 10);
    const appsResult = await lastValueFrom(
      this.svc.FindAll(
        { pagination, filters: appFilters as PwaAppFiltersQueryDto },
        metadata,
      ),
    );

    const appIds: string[] = (appsResult.items ?? []).map((i: any) => i.id);
    const analyticsResult =
      appIds.length > 0
        ? await this.analyticsClient.getBatchAnalytics(
            { appIds, from, to },
            metadata,
          )
        : { items: [] };

    const analyticsMap = new Map(
      (analyticsResult.items ?? []).map((a: any) => [a.appId, a]),
    );

    return {
      items: (appsResult.items ?? []).map((item: any) => ({
        ...item,
        analytics: analyticsMap.get(item.id) ?? null,
      })),
      total: appsResult.total,
    };
  }

  async updateApp(id: string, dto: UpdateAppDto, metadata?: Metadata) {
    const payload: any = { id, ...dto };
    if (payload.bonus !== undefined) {
      payload.bonus = JSON.stringify(payload.bonus);
    }
    if (Array.isArray(payload.translations)) {
      payload.translations = payload.translations.map((t: any) =>
        t?.bonus !== undefined ? { ...t, bonus: JSON.stringify(t.bonus) } : t,
      );
    }
    return await lastValueFrom(this.svc.UpdateApp(payload, metadata));
  }

  async deleteApp(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.DeleteApp({ id }, metadata));
  }

  async getStatuses(ids: string[], metadata?: Metadata) {
    return await lastValueFrom(this.svc.GetStatuses({ ids }, metadata));
  }
}
