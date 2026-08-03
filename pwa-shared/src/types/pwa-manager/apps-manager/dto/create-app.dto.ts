import { ApiProperty } from "@nestjs/swagger";
import {
  IsNotEmpty,
  IsString,
  MinLength,
  IsOptional,
  IsArray,
  ValidateNested,
  IsEnum,
  IsNumber,
  IsBoolean,
} from "class-validator";
import { Type } from "class-transformer";

export type EventType = "reg" | "dep" | "redep" | "sub";

export class TermDto {
  @ApiProperty({ example: "Terms of use..." })
  @IsString()
  @IsNotEmpty()
  text!: string;
}

export class TagDto {
  @ApiProperty({ example: "finance" })
  @IsString()
  @IsNotEmpty()
  text!: string;
}

export class GalleryImageDto {
  @ApiProperty({ example: "https://cdn.example.com/screenshot-1.png" })
  @IsString()
  @IsNotEmpty()
  url!: string;

  @ApiProperty({
    required: false,
    example: 0,
    description:
      "Порядок відображення картинки (за зростанням). За замовчуванням — порядок завантаження.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  order?: number;
}

export class CommentDto {
  @ApiProperty({ example: "Media Buyer 1", description: "Comment author" })
  @IsString()
  @IsNotEmpty()
  author!: string;

  @ApiProperty({
    example: "The logo needs to be changed",
    description: "Comment text",
  })
  @IsString()
  @IsNotEmpty()
  text!: string;

  @ApiProperty({ example: 5, description: "Rating" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  rating!: number;

  @ApiProperty({ required: false, example: 0, description: "Display order" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  order?: number;

  @ApiProperty({ required: false, example: "2022-01-01", description: "Date" })
  @IsOptional()
  @IsString()
  date?: string;
}

/**
 * One localized content variant of the PWA. Its `icon`/`gallery` images arrive
 * as multipart files under `translations[N][icon]` / `translations[N][gallery]`;
 * the gateway uploads them and fills `iconUrl` / `galleryUrls` before this DTO
 * reaches the manager. Exactly one translation should be `isDefault` — that
 * locale becomes the PWA's `mainLocale`.
 */
export class TranslationContentDto {
  @ApiProperty({ example: "en", description: "BCP-47 primary subtag" })
  @IsString()
  @IsNotEmpty()
  language!: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiProperty({ example: "My App" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  author?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  adsText?: string;

  @ApiProperty({ type: [CommentDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommentDto)
  comments?: CommentDto[];

  // Filled by the gateway after uploading the multipart image files.
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryUrls?: string[];
}

export class CreateAppDto {
  @ApiProperty({
    type: [TranslationContentDto],
    description:
      "Localized content variants. Each carries its own name/description/author/adsText/comments and (via multipart) icon + gallery. Exactly one should be isDefault.",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TranslationContentDto)
  translations!: TranslationContentDto[];

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  domainId!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  cloakId?: string;

  @ApiProperty({
    required: false,
    description:
      "Cloak config (geo cloaking) statically selected for this PWA at create time.",
  })
  @IsOptional()
  @IsString()
  cloakConfigId?: string;

  @ApiProperty({
    required: false,
    description: "Push scenario set this PWA uses (maps to pushConfigId)",
  })
  @IsOptional()
  @IsString()
  pushScenarioId?: string;

  @ApiProperty({
    required: false,
    description:
      "BonusPreset to attach (must belong to the actor's own organization). " +
      "Empty string explicitly unbinds the preset (mirrors cloakId's `|| null` convention).",
  })
  @IsOptional()
  @IsString()
  bonusPresetId?: string;

  ownerId!: string;

  // ── Comment generation config (stored; generation not run here) ──────────────
  @ApiProperty({
    required: false,
    description: "Number of comments to generate",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  commentGenerationN?: number;

  @ApiProperty({
    required: false,
    description: "Target rating for generated comments",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  commentGenerationRating?: number;

  @ApiProperty({
    required: false,
    description: "Prompt for comment generation",
  })
  @IsOptional()
  @IsString()
  commentGenerationPrompt?: string;

  // Optional explicit main locale; defaults to the isDefault translation.
  @ApiProperty({ required: false, example: "en" })
  @IsOptional()
  @IsString()
  lang?: string;

  // ── Legacy single-locale fields (optional; superseded by translations[]) ─────
  @ApiProperty({
    required: false,
    description: "Legacy: app name (use translations)",
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    required: false,
    description: "Legacy: description (use translations)",
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    required: false,
    type: [CommentDto],
    description: "Legacy: comments (use translations)",
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommentDto)
  comments?: CommentDto[];

  @ApiProperty({ type: [TermDto], description: "Array of legal texts" })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TermDto)
  terms!: TermDto[];

  @ApiProperty({
    type: [TagDto],
    description: "Array of tags for search and grouping",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TagDto)
  tags!: TagDto[];

  @ApiProperty({
    example: ["page_view", "registration", "deposit"],
    description: "List of events to track",
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  events!: EventType[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  destinationUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  productUrl?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  author?: string;

  @ApiProperty({
    required: false,
    example: 4.7,
    description: "Star rating (number or string)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  rating?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  adsText?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  categorySubtitle?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  reviewsCount?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  reviewsCountLabel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  appSize?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  appSizeLabel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  installCount?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  installCountLabel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  ageLimit?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  ageLimitLabel?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  verified?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsString({ each: true })
  galleryUrls?: string[];

  @ApiProperty({
    required: false,
    type: [GalleryImageDto],
    description:
      "Картинки галереї з порядком відображення. Зберігаються та віддаються відсортованими за полем order. Якщо передано, має пріоритет над galleryUrls.",
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GalleryImageDto)
  gallery?: GalleryImageDto[];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geos?: string[];

  @ApiProperty({
    required: false,
    type: [String],
    description:
      "PixelToken ids (uuid) this PWA tracks — Advanced → Tracking Events. Every event fans out to all of them.",
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  pixelIds?: string[];
}
