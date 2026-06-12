import { ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { PaginationQueryDto } from "../../../pagination-query.dto";
import { DomainFilterQueryDto } from "./filters-query.dto";

export class FindAllDomainsRequestDto {
  @ValidateNested()
  @Type(() => PaginationQueryDto)
  pagination: PaginationQueryDto;

  @ValidateNested()
  @Type(() => DomainFilterQueryDto)
  filters: DomainFilterQueryDto;
}
