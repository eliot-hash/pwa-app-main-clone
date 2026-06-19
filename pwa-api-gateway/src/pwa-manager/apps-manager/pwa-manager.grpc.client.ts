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
    const fileParts: { fieldname: string; filename: string; buffer: Buffer }[] =
      [];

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
        dto[part.fieldname] = part.value;
      }
    }

    this.logger.log(
      `parseMultipart done: dto.domainId="${dto.domainId}", keys=[${Object.keys(dto).join(",")}]`,
    );

    // Pass 2: process files with sharp/writeFile — after the stream is fully consumed.
    for (const { fieldname, filename, buffer } of fileParts) {
      const fileExt = extname(filename).toLowerCase();
      const isImage = [".jpg", ".jpeg", ".png", ".webp"].includes(fileExt);
      const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${isImage ? ".webp" : fileExt}`;
      const filePath = join(this.uploadDir, fileName);
      try {
        const fileBuffer = isImage
          ? await sharp(buffer).webp({ quality: 80 }).toBuffer()
          : buffer;
        await writeFile(filePath, fileBuffer);
        const url = `${protocol}://${host}/uploads/${fileName}`;
        if (fieldname === "icon") dto.iconUrl = url;
        else if (fieldname === "gallery") galleryUrls.push(url);
      } catch (e: any) {
        this.logger.warn(`Skipping invalid file "${fieldname}": ${e.message}`);
      }
    }

    return { dto, galleryUrls };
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

  formatDto(dto: any, galleryUrls: string[]): any {
    const numericFields = [
      "reviewsCount",
      "appSize",
      "installCount",
      "ageLimit",
    ];
    const jsonFields = ["comments", "terms", "tags"];

    if (galleryUrls.length > 0) {
      dto.galleryUrls = this.orderGalleryUrls(galleryUrls, dto.galleryOrder);
    }
    // galleryOrder is a transport-only hint; never forward it to the manager.
    delete dto.galleryOrder;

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
          console.log(`Failed to parse JSON for ${field}:`, e.message);
          dto[field] = [];
        }
      }
    }

    // Coerce comment rating to number (multipart sends strings)
    if (Array.isArray(dto.comments)) {
      dto.comments = dto.comments.map((c: any) => ({
        ...c,
        rating:
          c.rating !== undefined && c.rating !== null && c.rating !== ""
            ? Number(c.rating)
            : undefined,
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
    return await lastValueFrom(this.svc.UpdateApp({ id, ...dto }, metadata));
  }

  async deleteApp(id: string, metadata?: Metadata) {
    return await lastValueFrom(this.svc.DeleteApp({ id }, metadata));
  }

  async getStatuses(ids: string[], metadata?: Metadata) {
    return await lastValueFrom(this.svc.GetStatuses({ ids }, metadata));
  }
}
