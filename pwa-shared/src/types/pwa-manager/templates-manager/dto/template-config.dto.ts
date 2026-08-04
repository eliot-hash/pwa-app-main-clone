import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import {
  EventType,
  TagDto,
  TermDto,
  TranslationContentDto,
} from "../../apps-manager/dto/create-app.dto";

/**
 * The reusable store-listing part of a PWA — everything from CreateAppDto
 * EXCEPT the per-PWA fields (domainId, destinationUrl, productUrl,
 * pushScenarioId, cloakConfigId, ownerId). Stored verbatim as PwaTemplate.config,
 * so "create a PWA from a template" is a spread of this object plus the
 * per-PWA fields into CreateAppDto.
 */
export class TemplateConfigDto {
  @ApiProperty({
    type: [TranslationContentDto],
    description:
      "Localized content variants (name/description/author/adsText/comments + icon/gallery URLs). Exactly one should be isDefault.",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TranslationContentDto)
  translations!: TranslationContentDto[];

  @ApiProperty({ type: [TagDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TagDto)
  tags?: TagDto[];

  @ApiProperty({ type: [TermDto], required: false })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TermDto)
  terms?: TermDto[];

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  events?: EventType[];

  @ApiProperty({ required: false, example: "en" })
  @IsOptional()
  @IsString()
  lang?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  categorySubtitle?: string;

  @ApiProperty({ required: false, example: 4.7 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  rating?: number;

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
  installCount?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  installCountLabel?: string;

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

  @ApiProperty({ required: false, type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geos?: string[];

  @ApiProperty({ required: false, description: "Number of comments to generate" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  commentGenerationN?: number;

  @ApiProperty({ required: false, description: "Target rating for generated comments" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  commentGenerationRating?: number;

  @ApiProperty({ required: false, description: "Prompt for comment generation" })
  @IsOptional()
  @IsString()
  commentGenerationPrompt?: string;
}
