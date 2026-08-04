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
} from "@nestjs/common";
import { of } from "rxjs";
import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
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
        cloakConfigId: {
          type: "string",
          description: "Cloak config (geo cloaking) for this PWA",
        },
        status: { type: "string", enum: Object.values(PwaAppStatus) },
        description: { type: "string" },
        comments: { type: "string", example: "[]" },
        lang: { type: "string", example: "en" },
        tags: { type: "string", example: "[]" },
        events: { type: "string", example: "[]" },
        geos: { type: "string", example: "[]" },
        pixelIds: {
          type: "string",
          example: "[]",
          description: "JSON array of PixelToken ids (Advanced → Tracking Events)",
        },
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
        verified: { type: "boolean" },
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
      data.translationUrls,
    );

    return this.client.createApp(finalDto, buildGrpcMetadata(req));
  }

  @Post("app/:id/clone")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        domainId: {
          type: "string",
          description: "Target domain id — must be free (not bound to a PWA)",
        },
        name: {
          type: "string",
          description: "Optional name for the clone; defaults to the source name",
        },
      },
      required: ["domainId"],
    },
  })
  @ApiOperation({
    summary:
      "Clone a PWA: full copy (content, tags, terms, events, pixels, cloak config/push refs) onto a new domain. The clone starts as DRAFT with fresh VAPID keys and goes through the regular domain-bind flow.",
  })
  async cloneApp(
    @Param("id") id: string,
    @Req() req: any,
  ) {
    const { domainId, name } = req.body ?? {};
    return this.client.cloneApp(id, domainId, name, buildGrpcMetadata(req));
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
        cloakConfigId: {
          type: "string",
          description:
            "Cloak config (geo cloaking); empty string turns cloaking off",
        },
        status: { type: "string", enum: Object.values(PwaAppStatus) },
        description: { type: "string" },
        comments: { type: "string" },
        lang: { type: "string" },
        tags: { type: "string" },
        events: { type: "string" },
        geos: { type: "string" },
        pixelIds: { type: "string" },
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
        verified: { type: "boolean" },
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
    const finalDto = this.client.formatDto(
      data.dto,
      data.galleryUrls,
      data.translationFiles,
      data.translationUrls,
    );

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
