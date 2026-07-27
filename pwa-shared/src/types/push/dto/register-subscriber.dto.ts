import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class RegisterSubscriberDto {
  @ApiProperty() @IsString() @IsNotEmpty() endpoint!: string;
  @ApiProperty() @IsString() @IsNotEmpty() p256dh!: string;
  @ApiProperty() @IsString() @IsNotEmpty() authKey!: string;
  @ApiPropertyOptional({ example: 'BR' }) @IsString() @IsOptional() geo?: string;
  @ApiPropertyOptional({ example: 'pt' }) @IsString() @IsOptional() lang?: string;
  @ApiPropertyOptional({ example: 'America/Sao_Paulo' }) @IsString() @IsOptional() timezone?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() clientIp?: string;
  @ApiPropertyOptional({ description: 'Visitor session id — used as the stable identifier for split-push scenario assignment (falls back to endpoint).' })
  @IsString() @IsOptional() sessionId?: string;
}
