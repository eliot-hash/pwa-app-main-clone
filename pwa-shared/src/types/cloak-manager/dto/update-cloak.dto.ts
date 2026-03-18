import { PartialType } from '@nestjs/swagger';
import { CreateCloakDto } from './create-cloak.dto';
import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateCloakDto extends PartialType(CreateCloakDto) {
    @IsNotEmpty()
    id!: string;
}
