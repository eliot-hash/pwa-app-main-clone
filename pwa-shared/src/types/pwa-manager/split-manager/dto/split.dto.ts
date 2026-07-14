import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from "class-validator";

// One variant of a split: a PWA config and its traffic weight.
export class SplitVariantDto {
  @ApiProperty({ description: "PWA app id included in the split" })
  @IsUUID()
  pwaId!: string;

  @ApiProperty({ example: 80, description: "Relative traffic weight (>=1)" })
  @IsInt()
  @Min(1)
  weight!: number;
}

// Split PWA: a container binding ONE domain to several PWA configs by weight.
export class CreateSplitDto {
  @ApiPropertyOptional({ example: "Test" })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ description: "Domain the split is served on" })
  @IsUUID()
  @IsNotEmpty()
  domainId!: string;

  @ApiProperty({
    type: [SplitVariantDto],
    description: "Array of [pwaId, weight]",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SplitVariantDto)
  variants!: SplitVariantDto[];
}

export class UpdateSplitDto extends PartialType(CreateSplitDto) {}
