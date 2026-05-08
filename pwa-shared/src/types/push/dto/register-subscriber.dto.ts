import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterSubscriberDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() pwaAppId!: string;
  @ApiProperty() endpoint!: string;
  @ApiProperty() p256dh!: string;
  @ApiProperty() authKey!: string;
  @ApiPropertyOptional({ example: 'BR' }) geo?: string;
  @ApiPropertyOptional({ example: 'pt' }) lang?: string;
  @ApiPropertyOptional({ example: 'America/Sao_Paulo' }) timezone?: string;
}
