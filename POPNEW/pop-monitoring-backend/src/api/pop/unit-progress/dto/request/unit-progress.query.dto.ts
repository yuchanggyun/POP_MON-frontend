import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

export class UnitProgressUnitsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  /** 'YYYYMM' — 빈값이면 SP가 당월 처리 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  month?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @IsOptional()
  @IsString()
  serialNo?: string;
}

export class UnitProgressFiltersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;
}
