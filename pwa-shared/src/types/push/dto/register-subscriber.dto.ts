import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class RegisterSubscriberDto {
  @ApiProperty() @IsString() @IsNotEmpty() sessionId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() pwaAppId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() endpoint!: string;
  @ApiProperty() @IsString() @IsNotEmpty() p256dh!: string;
  @ApiProperty() @IsString() @IsNotEmpty() authKey!: string;
  @ApiPropertyOptional({ example: 'BR' }) @IsString() @IsOptional() geo?: string;
  @ApiPropertyOptional({ example: 'pt' }) @IsString() @IsOptional() lang?: string;
  @ApiPropertyOptional({ example: 'America/Sao_Paulo' }) @IsString() @IsOptional() timezone?: string;
}
