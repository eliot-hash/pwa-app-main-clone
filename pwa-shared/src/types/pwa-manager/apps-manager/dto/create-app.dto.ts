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
  @IsNumber()
  rating!: number;

  @ApiProperty({ example: "2022-01-01", description: "Date" })
  @IsOptional()
  @IsString()
  date!: string;
}

export class CreateAppDto {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  domainId!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  cloakId?: string;

  @ApiProperty({ required: false, description: "Push scenario set this PWA uses" })
  @IsOptional()
  @IsString()
  pushConfigId?: string;

  ownerId!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    type: [CommentDto],
    description: "Array of comments (author + text)",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CommentDto)
  comments!: CommentDto[];

  @ApiProperty({ example: "en" })
  @IsString()
  @IsNotEmpty()
  lang!: string;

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

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  rating?: string;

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
}
