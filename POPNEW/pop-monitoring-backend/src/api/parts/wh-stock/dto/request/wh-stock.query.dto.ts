import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class WhStockQueryDto {
  @Type(() => Number) @IsInt() bizUnit!: number;                       // 사업부문 필수
  @Matches(/^\d{8}$/) dateFr!: string;                                  // YYYYMMDD
  @Matches(/^\d{8}$/) dateTo!: string;
  @IsOptional() @Type(() => Number) @IsInt() factUnit?: number;
  @IsOptional() @Type(() => Number) @IsInt() whSeq?: number;
  @IsOptional() @Type(() => Number) @IsInt() smWHKind?: number;
  @IsOptional() @Type(() => Number) @IsInt() assetSeq?: number;
  @IsOptional() @IsString() @MaxLength(200) itemName?: string;
  @IsOptional() @IsString() @MaxLength(100) itemNo?: string;
  @IsOptional() @IsString() @MaxLength(100) spec?: string;
  @IsOptional() @Type(() => Number) @IsInt() itemClassLSeq?: number;
  @IsOptional() @Type(() => Number) @IsInt() itemClassMSeq?: number;
  @IsOptional() @Type(() => Number) @IsInt() itemClassSSeq?: number;
  @IsOptional() @IsIn(['S', 'B']) qryType?: string;                     // 실재고/자산재고
  @IsOptional() @IsIn(['', '1']) isUnitQry?: string;                    // 단위별조회
  @IsOptional() @Type(() => Number) @IsInt() categorySeq?: number;      // 0전체/-1미지정/N
}

export class WarehousesQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() bizUnit?: number;
}
export class ItemClassesQueryDto {
  @IsIn(['L', 'M', 'S']) level!: string;
  @IsOptional() @Type(() => Number) @IsInt() parentSeq?: number; // M이면 L의 MinorSeq, S면 M의 MinorSeq
}
