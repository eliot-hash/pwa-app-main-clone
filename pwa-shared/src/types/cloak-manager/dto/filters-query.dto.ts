import { IsOptional, IsString, IsEnum } from 'class-validator';
import { CloakStatus } from '../enum/cloak-status.enum';

export class CloakFiltersQueryDto {
    @IsOptional()
    @IsString()
    name?: string;

    @IsOptional()
    @IsEnum(CloakStatus)
    status?: CloakStatus;

    @IsOptional()
    @IsString()
    campaignId?: string;

    @IsOptional()
    @IsString()
    teamId?: string;
}
