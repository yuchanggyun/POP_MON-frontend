import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * FE 조립 라인 금일 작업 그리드 raw row.
 * 각 PROC_N 컬럼은 카드 텍스트(모델/호기, 공정명, 작업인원, 투입공수, 작업자)
 * 또는 null. PROC_15는 행번호, PROC_16은 항상 null.
 */
export class FeTodayGridRowResponseDto {
  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_1?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_2?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_3?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_4?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_5?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_6?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_7?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_8?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_9?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_10?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_11?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_12?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_13?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_14?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_15?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  PROC_16?: string | null;
}
