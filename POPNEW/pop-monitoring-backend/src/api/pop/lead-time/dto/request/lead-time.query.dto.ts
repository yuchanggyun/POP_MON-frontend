import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class LeadTimeQueryDto {
  /** 사업장 (기본 CP=2 — 완성확인 데이터가 유일하게 안정 적재되는 단위) */
  @ApiPropertyOptional({ type: Number, description: '공장단위 (기본 2=CP)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  factUnit?: number;

  /** 조회 기간 (개월, 완성일 기준) */
  @ApiPropertyOptional({ enum: [3, 6, 12, 24], description: '기본 12개월' })
  @IsOptional()
  @Type(() => Number)
  @IsIn([3, 6, 12, 24])
  months?: number;
}
