import { IsArray, IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ItemSearchQueryDto {
  @IsOptional() @IsString() @MaxLength(100) query?: string;       // 품번/품명/규격 LIKE
  @IsOptional() @Type(() => Number) @IsInt() categorySeq?: number; // 0=전체
  @IsOptional() @IsString() unassigned?: string;                   // '1'=미지정만
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageSize?: number;
}

export class MappingItemDto {
  @Type(() => Number) @IsInt() itemSeq!: number;
  @IsOptional() @Type(() => Number) @IsInt() categorySeq?: number | null; // null/생략=해제
}
export class MappingBodyDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => MappingItemDto) items!: MappingItemDto[];
}

export class BulkRowDto {
  @IsString() @MaxLength(100) itemNo!: string;
  @IsString() @MaxLength(20) categoryCode!: string;
}
export class BulkBodyDto {
  @IsBoolean() dryRun!: boolean;
  @IsArray() @ValidateNested({ each: true }) @Type(() => BulkRowDto) rows!: BulkRowDto[];
}
