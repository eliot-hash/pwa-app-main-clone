import { Inject, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { Metadata } from "@grpc/grpc-js";
import { lastValueFrom, Observable } from "rxjs";
import { mkdirSync, existsSync } from "fs";
import { writeFile } from "fs/promises";
import { join, extname } from "path";
import * as sharp from "sharp";
import {
  CreateAppDto,
  UpdateAppDto,
  PaginationQueryDto,
  PwaAppFiltersQueryDto,
} from "../../../../pwa-shared/src";
import { AnalyticsGrpcClient } from "../../analytics/analytics.grpc.client";

interface PwaAppsManagerService {
  CreateApp(data: CreateAppDto, md?: Metadata): Observable<any>;
  FindOne(data: { app_id: string }, md?: Metadata): Observable<any>;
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
  private readonly uploadDir = join(process.cwd(), "uploads");
  private readonly logger = new Logger(PwaManagerGrpcClient.name);

  constructor(
    @Inject("APPS_MANAGER_GRPC") private client: ClientGrpc,
    private readonly analyticsClient: AnalyticsGrpcClient,
  ) {
    if (!existsSync(this.uploadDir)) {
      mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  onModuleInit() {
    this.svc = this.client.getService<PwaAppsManagerService>(
      "PwaAppsManagerService",
    );
  }

  async parseMultipart(req: any) {
    const parts = req.parts();
    const dto: any = {};
    const galleryUrls: string[] = [];
    const protocol = req.protocol || "http";
    const host = req.headers.host;

    for await (const part of parts) {
      if (part.file) {
        // Buffer the entire stream first — this guarantees the multipart parser
        // advances to the next part regardless of what happens during processing.
        // Using pipeline/pipe leaves the stream in an ambiguous state on error,
        // causing busboy to stall and subsequent text fields (e.g. domainId) to be lost.
        const chunks: Buffer[] = [];
        try {
          for await (const chunk of part.file) {
            chunks.push(chunk as Buffer);
          }
        } catch (e: any) {
          this.logger.warn(`Error reading file "${part.fieldname}": ${e.message}`);
          continue;
        }

        const buffer = Buffer.concat(chunks);
        if (buffer.length === 0 || !part.filename) {
          this.logger.warn(`Skipping empty/unnamed file for "${part.fieldname}"`);
          continue;
        }

        const fileExt = extname(part.filename).toLowerCase();
        const baseName = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const isImage = [".jpg", ".jpeg", ".png", ".webp"].includes(fileExt);
        const finalExt = isImage ? ".webp" : fileExt;
        const fileName = `${baseName}${finalExt}`;
        const filePath = join(this.uploadDir, fileName);

        try {
          const fileBuffer = isImage
            ? await sharp(buffer).webp({ quality: 80 }).toBuffer()
            : buffer;
          await writeFile(filePath, fileBuffer);
        } catch (e: any) {
          this.logger.warn(`Skipping invalid image for "${part.fieldname}": ${e.message}`);
          continue;
        }

        const url = `${protocol}://${host}/uploads/${fileName}`;

        if (part.fieldname === "icon") {
          dto.iconUrl = url;
        } else if (part.fieldname === "gallery") {
          galleryUrls.push(url);
        }
      } else {
        dto[part.fieldname] = part.value;
      }
    }
    return { dto, galleryUrls };
  }

  formatDto(dto: any, galleryUrls: string[]): any {
    const numericFields = [
      "reviewsCount",
      "appSize",
      "installCount",
      "ageLimit",
    ];
    const jsonFields = ["comments", "terms", "tags"];

    if (galleryUrls.length > 0) {
      dto.galleryUrls = galleryUrls;
    }

    for (const field of numericFields) {
      if (dto[field] !== undefined) {
        dto[field] = Number(dto[field]) || 0;
      }
    }

    for (const field of jsonFields) {
      if (typeof dto[field] === "string") {
        try {
          dto[field] = JSON.parse(dto[field]);
        } catch (e: any) {
          console.log(`Помилка парсингу JSON для ${field}:`, e.message);
          dto[field] = [];
        }
      }
    }

    // Coerce comment rating to number (multipart sends strings)
    if (Array.isArray(dto.comments)) {
      dto.comments = dto.comments.map((c: any) => ({
        ...c,
        rating: c.rating !== undefined && c.rating !== null && c.rating !== "" ? Number(c.rating) : undefined,
      }));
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

    if (dto.events.length === 0) {
      dto.events = ["reg", "dep", "sub", "redep"];
    }

    return dto;
  }

  async createApp(dto: CreateAppDto, metadata?: Metadata) {
    return await lastValueFrom(this.svc.CreateApp(dto, metadata));
  }

  async findOne(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.FindOne({ app_id: id }, metadata));
  }


  async findAll(
    pagination: PaginationQueryDto,
    filters?: PwaAppFiltersQueryDto,
    metadata?: Metadata,
  ) {
    const { from, to, ...appFilters } = filters ?? {};
    const appsResult = await lastValueFrom(
      this.svc.FindAll({ pagination, filters: appFilters as PwaAppFiltersQueryDto }, metadata),
    );

    const appIds: string[] = (appsResult.items ?? []).map((i: any) => i.id);
    const analyticsResult = appIds.length > 0
      ? await this.analyticsClient.getBatchAnalytics({ appIds, from, to }, metadata)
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
    return await lastValueFrom(this.svc.UpdateApp({ id, ...dto }, metadata));
  }

  async deleteApp(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.DeleteApp({ id }, metadata));
  }

  async getStatuses(ids: string[], metadata?: Metadata) {
    return await lastValueFrom(this.svc.GetStatuses({ ids }, metadata));
  }
}
