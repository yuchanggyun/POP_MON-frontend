import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * AT 브레이커 라인 카드 그리드 raw row (daily/live 공용).
 * 각 PROC_N 컬럼은 카드 텍스트(모델/품번/품명, 세부공정명, [시작시간],
 * 작업인원, 투입공수, 작업자) 또는 행번호("1") 또는 null.
 * 실측(FactUnit=4): PROC_1~PROC_4 카드, PROC_5=행번호, PROC_6=NULL.
 */
export class AtGridRowResponseDto {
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
}
