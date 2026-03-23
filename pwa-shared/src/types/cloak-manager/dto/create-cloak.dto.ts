import { ApiProperty } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsString,
    IsOptional,
    IsArray,
    ValidateNested,
    IsEnum,
    IsInt,
    IsBoolean,
    IsObject
} from 'class-validator';
import { Type } from 'class-transformer';
import { CloakStatus } from '../enum/cloak-status.enum';
import { CloakPlatform } from '../enum/cloak-platform.enum';
import { CloakDirection } from '../enum/cloak-direction.enum';
import { CloakRedirectType } from '../enum/cloak-redirect-type.enum';

export class CloakBranchDto {
    @ApiProperty({ enum: CloakPlatform })
    @IsEnum(CloakPlatform)
    platform!: CloakPlatform;

    @ApiProperty({ enum: CloakDirection })
    @IsEnum(CloakDirection)
    direction!: CloakDirection;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    pwaId?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    finalUrl?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    prelanderId?: string;

    @ApiProperty({ default: false })
    @IsBoolean()
    @IsOptional()
    internalLander?: boolean;

    @ApiProperty({ enum: CloakRedirectType, default: CloakRedirectType.no_redirect })
    @IsEnum(CloakRedirectType)
    @IsOptional()
    redirectType?: CloakRedirectType;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsObject()
    split?: any;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsObject()
    sticky?: any;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsObject()
    paramsTemplate?: any;

    @ApiProperty({ default: true })
    @IsBoolean()
    @IsOptional()
    carryUtms?: boolean;
}

export class CloakSegmentDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    name!: string;

    @ApiProperty({ description: 'Country code (e.g., UA)', example: 'UA' })
    @IsString()
    @IsNotEmpty()
    geo!: string;

    @ApiProperty({ type: [CloakBranchDto], required: false })
    @IsArray()
    @IsOptional()
    @ValidateNested({ each: true })
    @Type(() => CloakBranchDto)
    branches?: CloakBranchDto[];
}

export class CreateCloakDto {
    @ApiProperty()
    @IsString()
    @IsNotEmpty()
    name!: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    domainId?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    campaignId?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    teamId?: string;

    @ApiProperty({ type: [CloakSegmentDto] })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CloakSegmentDto)
    segments!: CloakSegmentDto[];

    ownerId?: string;
}
