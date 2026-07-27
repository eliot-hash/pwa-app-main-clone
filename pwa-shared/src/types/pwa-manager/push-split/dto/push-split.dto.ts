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

// One variant of a push split: a push scenario set and its assignment weight.
export class PushSplitVariantDto {
  @ApiProperty({ description: "Push scenario set id included in the split" })
  @IsUUID()
  scenarioSetId!: string;

  @ApiProperty({ example: 50, description: "Relative assignment weight (>=1)" })
  @IsInt()
  @Min(1)
  weight!: number;
}

// Split Pushes: bind ONE PWA to several push scenario sets by weight. On
// subscribe a user is assigned exactly one set (same weighted math as the
// router's PWA split) and receives that set's pushes.
export class CreatePushSplitDto {
  @ApiPropertyOptional({ example: "AB test pushes" })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ description: "PWA the split is attached to" })
  @IsUUID()
  @IsNotEmpty()
  pwaAppId!: string;

  @ApiProperty({
    type: [PushSplitVariantDto],
    description: "Array of [scenarioSetId, weight]",
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PushSplitVariantDto)
  variants!: PushSplitVariantDto[];
}

export class UpdatePushSplitDto extends PartialType(CreatePushSplitDto) {}
