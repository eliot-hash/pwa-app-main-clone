import { IsString, IsNotEmpty } from 'class-validator';

export class CheckDomainDto {
  @IsString()
  @IsNotEmpty()
  hostname: string;
}

export class CheckDomainResponseDto {
  hostname: string;
  available: boolean;
  price: number;
  currency: string;
  period: string;
}
