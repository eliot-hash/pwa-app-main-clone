import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from "@nestjs/swagger";
import { BonusPresetGrpcClient } from "./bonus-preset.grpc.client";
import { AssetsGrpcClient } from "../../assets/assets.grpc.client";
import { buildGrpcMetadata } from "../../common/jwt-to-metadata";
import { JwtAuthGuard } from "../../common/jwt-auth.guard";
import {
  CreateBonusPresetDto,
  UpdateBonusPresetDto,
  GAME_TYPE_REGISTRY,
} from "../../../../pwa-shared/src";

interface MultipartFilePart {
  fieldname: string;
  filename: string;
  buffer: Buffer;
}

@ApiTags("Bonus Presets")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("bonus-presets")
export class BonusPresetHttpController {
  constructor(
    private readonly client: BonusPresetGrpcClient,
    private readonly assetsClient: AssetsGrpcClient,
  ) {}

  // Reads the multipart stream once into a flat text-field dto + a list of
  // uploaded files. Asset-slot interpretation (which keys are valid, which
  // files to upload) needs the resolved gameType, so it happens separately
  // in buildAssetSlots() — the caller may still need to look that up (update
  // without a resubmitted gameType field falls back to the existing preset).
  private async readMultipart(
    req: any,
  ): Promise<{ dto: Record<string, any>; fileParts: MultipartFilePart[] }> {
    const parts = req.parts();
    const dto: Record<string, any> = {};
    const fileParts: MultipartFilePart[] = [];

    for await (const part of parts) {
      if (part.file) {
        const buffer = await part.toBuffer();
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

    return { dto, fileParts };
  }

  private parseContentsField(dto: Record<string, any>): void {
    if (typeof dto.contents !== "string") return;
    try {
      dto.contents = dto.contents ? JSON.parse(dto.contents) : undefined;
    } catch {
      throw new BadRequestException('Invalid JSON in "contents"');
    }
  }

  private toWirePayload<T extends Record<string, any>>(dto: T): T {
    const asJson = (value: unknown) =>
      value === undefined || typeof value === "string"
        ? value
        : JSON.stringify(value);

    return {
      ...dto,
      ...(dto.config !== undefined && { config: asJson(dto.config) }),
      ...(dto.assetSlots && {
        assetSlots: Object.fromEntries(
          Object.entries(dto.assetSlots as Record<string, unknown>).map(
            ([slot, url]) => [slot, url == null ? "" : String(url)],
          ),
        ),
      }),
      ...(Array.isArray(dto.contents) && {
        contents: dto.contents.map((content: any) => ({
          ...content,
          bonus: asJson(content?.bonus),
        })),
      }),
    };
  }

  private async buildAssetSlots(
    dto: Record<string, any>,
    fileParts: MultipartFilePart[],
    gameType: string,
    existingSlots: Record<string, string> = {},
  ): Promise<Record<string, string>> {
    const definition = GAME_TYPE_REGISTRY[gameType];
    if (!definition) {
      throw new BadRequestException(`Unknown gameType "${gameType}"`);
    }
    const expectedSlots = definition.assetSlots;
    const assetSlots: Record<string, string> = {};
    for (const slot of expectedSlots) {
      assetSlots[slot] = existingSlots[slot] ?? "";
    }

    for (const key of Object.keys(dto)) {
      if (
        key === "name" ||
        key === "gameType" ||
        key === "config" ||
        key === "contents"
      )
        continue;
      if (!expectedSlots.includes(key)) {
        throw new BadRequestException(
          `Unknown asset slot "${key}" for gameType "${gameType}"`,
        );
      }
      assetSlots[key] = dto[key] ? String(dto[key]) : "";
      delete dto[key];
    }

    for (const { fieldname, filename, buffer } of fileParts) {
      if (!expectedSlots.includes(fieldname)) {
        throw new BadRequestException(
          `Unknown asset slot "${fieldname}" for gameType "${gameType}"`,
        );
      }
      assetSlots[fieldname] = await this.assetsClient.upload(buffer, filename);
    }

    return assetSlots;
  }

  @Post()
  @HttpCode(201)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        gameType: { type: "string", example: "WHEEL" },
      },
      description:
        "Plus one field per GAME_TYPE_REGISTRY[gameType].assetSlots — either a " +
        "binary file (new upload) or a string (existing URL, kept as-is).",
      required: ["name", "gameType"],
    },
  })
  @ApiOperation({ summary: "Create a bonus preset (gameType + assetSlots)" })
  async create(@Req() req: any) {
    const metadata = buildGrpcMetadata(req);
    if (!req.isMultipart()) {
      return this.client.create(
        this.toWirePayload(req.body ?? {}) as CreateBonusPresetDto,
        metadata,
      );
    }

    const { dto, fileParts } = await this.readMultipart(req);
    if (!dto.gameType) {
      throw new BadRequestException("gameType is required");
    }
    this.parseContentsField(dto);
    dto.assetSlots = await this.buildAssetSlots(dto, fileParts, dto.gameType);
    return this.client.create(
      this.toWirePayload(dto) as CreateBonusPresetDto,
      metadata,
    );
  }

  @Get()
  @HttpCode(200)
  @ApiOperation({ summary: "List bonus presets of the caller's organization" })
  async findAll(@Req() req: any) {
    return this.client.findAll({}, buildGrpcMetadata(req));
  }

  @Get("catalog")
  @HttpCode(200)
  @ApiOperation({
    summary:
      "List the seeded, read-only template catalog — same rows for every organization",
  })
  async findCatalog(@Req() req: any) {
    return this.client.findCatalog(buildGrpcMetadata(req));
  }

  @Get(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Get a bonus preset by id" })
  async findOne(@Param("id") id: string, @Req() req: any) {
    return this.client.findOne(id, buildGrpcMetadata(req));
  }

  @Get(":id/usage-count")
  @HttpCode(200)
  @ApiOperation({
    summary:
      "Count of PwaApp bound to this preset — for the pre-save 'N apps use this' warning",
  })
  async usageCount(@Param("id") id: string, @Req() req: any) {
    return this.client.countBoundApps(id, buildGrpcMetadata(req));
  }

  @Put(":id")
  @HttpCode(200)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        gameType: { type: "string", example: "WHEEL" },
      },
      description:
        "Same shape as create. gameType may be omitted if unchanged — falls back " +
        "to the existing preset's gameType to resolve expected asset slots.",
    },
  })
  @ApiOperation({ summary: "Update a bonus preset (name and/or assetSlots)" })
  async update(@Param("id") id: string, @Req() req: any) {
    const metadata = buildGrpcMetadata(req);
    if (!req.isMultipart()) {
      return this.client.update(
        id,
        this.toWirePayload(req.body ?? {}) as UpdateBonusPresetDto,
        metadata,
      );
    }

    const { dto, fileParts } = await this.readMultipart(req);
    const existing = await this.client.findOne(id, metadata);
    const gameType = dto.gameType ?? existing?.gameType;
    if (!gameType) {
      throw new BadRequestException("gameType is required");
    }
    this.parseContentsField(dto);
    dto.assetSlots = await this.buildAssetSlots(
      dto,
      fileParts,
      gameType,
      existing?.assetSlots ?? {},
    );
    return this.client.update(
      id,
      this.toWirePayload(dto) as UpdateBonusPresetDto,
      metadata,
    );
  }

  @Delete(":id")
  @HttpCode(200)
  @ApiOperation({ summary: "Delete a bonus preset (soft)" })
  async remove(@Param("id") id: string, @Req() req: any) {
    return this.client.remove(id, buildGrpcMetadata(req));
  }

  @Post(":id/duplicate")
  @HttpCode(201)
  @ApiOperation({
    summary: "Duplicate a bonus preset (asset URLs copied as-is)",
  })
  async duplicate(@Param("id") id: string, @Req() req: any) {
    return this.client.duplicate(id, buildGrpcMetadata(req));
  }
}
