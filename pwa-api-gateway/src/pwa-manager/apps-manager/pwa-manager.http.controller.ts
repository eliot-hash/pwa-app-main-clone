import {
  Controller,
  HttpCode,
  Post,
  Get,
  Put,
  Delete,
  Req,
  Param,
  UseGuards,
  Query,
  Sse,
  MessageEvent,
} from "@nestjs/common";
import { Observable, interval, of } from "rxjs";
import { concatMap, take, takeWhile } from "rxjs/operators";
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";
import { PwaManagerGrpcClient } from "./pwa-manager.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import {
  PaginationQueryDto,
  PwaAppStatus,
  PwaAppFiltersQueryDto,
} from "../../../../pwa-shared/src";
import { JwtAuthGuard } from "pwa-api-gateway/src/common/jwt-auth.guard";

@Controller("pwa-apps-manager")
@ApiTags("Apps Manager")
export class PwaManagerHttpController {
  constructor(private readonly client: PwaManagerGrpcClient) {}

  @Post("app")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        domainId: { type: "string" },
        cloakId: { type: "string" },
        status: { type: "string", enum: Object.values(PwaAppStatus) },
        description: { type: "string" },
        comments: { type: "string", example: "[]" },
        lang: { type: "string", example: "en" },
        terms: { type: "string", example: "[]" },
        tags: { type: "string", example: "[]" },
        events: { type: "string", example: "[]" },
        geos: { type: "string", example: "[]" },
        destinationUrl: { type: "string" },
        productUrl: { type: "string" },
        author: { type: "string" },
        rating: { type: "string" },
        adsText: { type: "string" },
        category: { type: "string" },
        categorySubtitle: { type: "string" },
        reviewsCount: { type: "number" },
        reviewsCountLabel: { type: "string" },
        appSize: { type: "number" },
        appSizeLabel: { type: "string" },
        installCount: { type: "number" },
        installCountLabel: { type: "string" },
        ageLimit: { type: "number" },
        ageLimitLabel: { type: "string" },
        icon: { type: "string", format: "binary" },
        gallery: { type: "array", items: { type: "string", format: "binary" } },
        galleryOrder: {
          type: "string",
          example: "[2,0,1]",
          description:
            "JSON-масив чисел, паралельний файлам gallery (у порядку додавання). Кожне число — бажана позиція відповідної картинки. Без нього — порядок завантаження.",
        },
      },
      required: ["name", "domainId", "status", "lang"],
    },
  })
  @ApiOperation({
    summary: "Creates a new PWA application record with images.",
  })
  async createApp(@Req() req: any) {
    if (!req.isMultipart()) {
      return this.client.createApp(req.body, buildGrpcMetadata(req));
    }

    const data = await this.client.parseMultipart(req);
    const finalDto = this.client.formatDto(
      data.dto,
      data.galleryUrls,
      data.translationFiles,
    );

    return this.client.createApp(finalDto, buildGrpcMetadata(req));
  }

  @Put("app/:id")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        domainId: { type: "string" },
        cloakId: { type: "string" },
        status: { type: "string", enum: Object.values(PwaAppStatus) },
        description: { type: "string" },
        comments: { type: "string" },
        lang: { type: "string" },
        terms: { type: "string" },
        tags: { type: "string" },
        events: { type: "string" },
        geos: { type: "string" },
        destinationUrl: { type: "string" },
        productUrl: { type: "string" },
        author: { type: "string" },
        rating: { type: "string" },
        adsText: { type: "string" },
        category: { type: "string" },
        categorySubtitle: { type: "string" },
        reviewsCount: { type: "number" },
        reviewsCountLabel: { type: "string" },
        appSize: { type: "number" },
        appSizeLabel: { type: "string" },
        installCount: { type: "number" },
        installCountLabel: { type: "string" },
        ageLimit: { type: "number" },
        ageLimitLabel: { type: "string" },
        icon: { type: "string", format: "binary" },
        gallery: { type: "array", items: { type: "string", format: "binary" } },
        galleryOrder: {
          type: "string",
          example: "[2,0,1]",
          description:
            "JSON-масив чисел, паралельний файлам gallery (у порядку додавання). Кожне число — бажана позиція відповідної картинки. Без нього — порядок завантаження.",
        },
      },
    },
  })
  @ApiOperation({ summary: "Updates an existing PWA application with images." })
  async updateApp(@Param("id") id: string, @Req() req: any) {
    if (!req.isMultipart()) {
      return this.client.updateApp(id, req.body, buildGrpcMetadata(req));
    }

    const data = await this.client.parseMultipart(req);
    const finalDto = this.client.formatDto(data.dto, data.galleryUrls);

    return this.client.updateApp(id, finalDto, buildGrpcMetadata(req));
  }

  @Get("app/:id")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Retrieves PWA application details by ID." })
  async findOne(@Param("id") id: string, @Req() req: any) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Sse("apps/status")
  @ApiOperation({ summary: "SSE stream for multiple PWA applications statuses" })
  @ApiQuery({ name: "ids", required: true, description: "Comma-separated list of app IDs" })
  statuses(@Query("ids") idsStr: string, @Req() req: any): Observable<MessageEvent> {
    const metadata = buildGrpcMetadata(req);
    const ids = idsStr ? idsStr.split(",").map(id => id.trim()).filter(id => id.length > 0) : [];

    if (ids.length === 0) {
      return of({ data: { type: "error", message: "No ids provided" } } as MessageEvent);
    }

    return interval(2000).pipe(
      concatMap(async () => {
        try {
          const res = await this.client.getStatuses(ids, metadata);
          return { data: { type: "update", apps: res.items || [] } } as MessageEvent;
        } catch (err: any) {
          const message = err?.details ?? err?.message ?? "Unknown error";
          return { data: { type: "error", message } } as MessageEvent;
        }
      }),
      takeWhile(
        (event: any) => {
          if (event.data.type === "error") return false;
          const allFinal = event.data.apps.every((app: any) =>
            [
              PwaAppStatus.PUBLISHED,
              PwaAppStatus.ARCHIVED,
              PwaAppStatus.EXPIRED,
              "error",
            ].includes(app.status)
          );
          return !allFinal;
        },
        true,
      ),
      take(300),
    );
  }

  @Get("apps")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary:
      "Retrieves a list of PWA applications with pagination and filters.",
  })
  async findAll(
    @Query() pagination: PaginationQueryDto,
    @Query() filters: PwaAppFiltersQueryDto,
    @Req() req: any,
  ) {
    return this.client.findAll(pagination, filters, buildGrpcMetadata(req));
  }

  @Delete("app/:id")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Deletes a PWA application." })
  async deleteApp(@Param("id") id: string, @Req() req: any) {
    return this.client.deleteApp(id, buildGrpcMetadata(req));
  }

}
