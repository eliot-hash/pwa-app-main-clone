import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
  OmitType,
} from "@nestjs/swagger";
import { TemplatesGrpcClient } from "./templates.grpc.client";
import { PwaManagerGrpcClient } from "../apps-manager/pwa-manager.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import {
  CreatePwaFromTemplateDto,
  CreateTemplateFromPwaDto,
  TemplatesFiltersQueryDto,
  TemplateStatus,
} from "../../../../pwa-shared/src";

// PWA Templates: reusable store-listing presets. A template carries the whole
// listing (icon, gallery, localized content, category, rating/installs meta,
// comments, tags, terms); domain/URLs/push/cloak are chosen per-PWA when a PWA
// is created from a template.
// templateId comes from the path, so it is omitted from the body. Declared as a
// real class (not a TS `Omit<>`, which is erased at runtime) so Swagger renders
// the request body schema.
class CreatePwaFromTemplateBodyDto extends OmitType(CreatePwaFromTemplateDto, [
  "templateId",
] as const) {}

@ApiTags("PWA Templates")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("pwa-templates")
export class TemplatesHttpController {
  constructor(
    private readonly client: TemplatesGrpcClient,
    private readonly pwaClient: PwaManagerGrpcClient,
  ) {}

  /**
   * Multipart forms arrive flat (same field naming as the create-PWA form,
   * incl. translations[N][icon] / translations[N][gallery] files). Reuse the
   * apps-manager parse/upload pipeline, then split the flat dto into the
   * template envelope (name/status) + listing config.
   */
  private async parseBody(req: any) {
    if (!req.isMultipart()) {
      return req.body;
    }
    const data = await this.pwaClient.parseMultipart(req);
    const flat = this.pwaClient.formatDto(
      data.dto,
      data.galleryUrls,
      data.translationFiles,
      data.translationUrls,
    );
    return this.toTemplatePayload(flat);
  }

  private toTemplatePayload(flat: any) {
    const {
      name,
      status,
      // per-PWA fields have no place on a template — drop them if sent
      domainId: _domainId,
      destinationUrl: _destinationUrl,
      productUrl: _productUrl,
      pushScenarioId: _pushScenarioId,
      cloakConfigId: _cloakConfigId,
      // legacy top-level media — merged into the default translation below
      iconUrl,
      galleryUrls,
      ...config
    } = flat;

    if (
      (iconUrl || galleryUrls?.length) &&
      Array.isArray(config.translations) &&
      config.translations.length
    ) {
      const di = config.translations.findIndex((t: any) => t?.isDefault);
      const i = di >= 0 ? di : 0;
      const t = config.translations[i];
      config.translations[i] = {
        ...t,
        iconUrl: t.iconUrl ?? iconUrl,
        galleryUrls: t.galleryUrls?.length ? t.galleryUrls : galleryUrls,
      };
    }

    return { name, status, config };
  }

  @Post()
  @HttpCode(201)
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Template name" },
        status: { type: "string", enum: Object.values(TemplateStatus) },
        lang: { type: "string" },
        translations: {
          type: "string",
          description:
            "JSON array of localized listing variants (same shape as create-PWA)",
        },
        tags: { type: "string" },
        events: { type: "string" },
        geos: { type: "string" },
        category: { type: "string" },
        categorySubtitle: { type: "string" },
        rating: { type: "string" },
        reviewsCount: { type: "number" },
        reviewsCountLabel: { type: "string" },
        appSize: { type: "number" },
        appSizeLabel: { type: "string" },
        installCount: { type: "number" },
        installCountLabel: { type: "string" },
        ageLimit: { type: "number" },
        ageLimitLabel: { type: "string" },
        verified: { type: "boolean" },
      },
      required: ["name"],
    },
  })
  @ApiOperation({
    summary: "Create a PWA template (listing preset, no domain)",
  })
  async create(@Req() req: any) {
    const payload = await this.parseBody(req);
    return this.client.create(payload, buildGrpcMetadata(req));
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List templates visible to the caller" })
  async findAll(@Query() query: TemplatesFiltersQueryDto, @Req() req: any) {
    return this.client.findAll(query ?? {}, buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a template by ID" })
  async findOne(@Param("id") id: string, @Req() req: any) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Template name" },
        status: { type: "string", enum: Object.values(TemplateStatus) },
        lang: { type: "string" },
        translations: {
          type: "string",
          description:
            "JSON array of localized listing variants (same shape as create-PWA)",
        },
        tags: { type: "string" },
        events: { type: "string" },
        geos: { type: "string" },
        category: { type: "string" },
        categorySubtitle: { type: "string" },
        rating: { type: "string" },
        reviewsCount: { type: "number" },
        reviewsCountLabel: { type: "string" },
        appSize: { type: "number" },
        appSizeLabel: { type: "string" },
        installCount: { type: "number" },
        installCountLabel: { type: "string" },
        ageLimit: { type: "number" },
        ageLimitLabel: { type: "string" },
        verified: { type: "boolean" },
      },
    },
  })
  @ApiOperation({ summary: "Update a template (config is a full replace)" })
  async update(@Param("id") id: string, @Req() req: any) {
    const payload = await this.parseBody(req);
    return this.client.update(id, payload, buildGrpcMetadata(req));
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a template (soft)" })
  async remove(@Param("id") id: string, @Req() req: any) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }

  @Post("from-pwa")
  @HttpCode(201)
  @ApiOperation({
    summary: "Snapshot an existing PWA's listing into a reusable template",
  })
  async createFromPwa(@Body() dto: CreateTemplateFromPwaDto, @Req() req: any) {
    return this.client.createFromPwa(dto, buildGrpcMetadata(req));
  }

  @Post(":id/create-pwa")
  @HttpCode(201)
  @ApiOperation({
    summary:
      "Create a PWA from a template — only domain/URLs/push/cloak config are supplied here",
  })
  @ApiBody({ type: CreatePwaFromTemplateBodyDto })
  async createPwaFromTemplate(
    @Param("id") id: string,
    @Body() dto: CreatePwaFromTemplateBodyDto,
    @Req() req: any,
  ) {
    return this.client.createPwaFromTemplate(
      { ...(dto as CreatePwaFromTemplateDto), templateId: id },
      buildGrpcMetadata(req),
    );
  }
}
