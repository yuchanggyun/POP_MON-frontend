import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

export class UnitProgressUnitsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  /** 'YYYYMM' 단일 월(하위호환 — monthFrom/monthTo 없을 때 fallback) */
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  month?: string;

  /** 'YYYYMM' 작업월 From (빈값이면 monthTo 또는 당월) */
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  monthFrom?: string;

  /** 'YYYYMM' 작업월 To (빈값이면 monthFrom 또는 당월). 범위 내 각 월 SP 호출·병합 */
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  monthTo?: string;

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
