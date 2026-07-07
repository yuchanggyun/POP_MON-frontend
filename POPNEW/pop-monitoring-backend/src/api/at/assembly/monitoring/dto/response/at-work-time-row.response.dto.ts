import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * AT 금일 작업 시각 행 (evdm_SPDPOPDailyWorkerHistoryQueryBoard).
 * 개인 작업일지 기반 작업자×세션 단위 — 카드(플랜×공정) 시각은
 * 프론트에서 (prodPlanNo, procName) 그룹의 MIN(Fr)/MAX(To)로 집계한다.
 * 진행중 세션은 workingHourTo가 빈 문자열.
 */
export class AtWorkTimeRowResponseDto {
  @ApiProperty({ type: Number })
  workSeq!: number;

  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  prodPlanNo!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  procTypeSeq!: number | null;

  @ApiProperty({ type: String })
  procTypeName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  procSeq!: number | null;

  @ApiProperty({ type: String, description: '세부공정명 (AT_ 접두 포함)' })
  procName!: string;

  @ApiProperty({ type: String, description: '작업일 (YYYYMMDD)' })
  workingDate!: string;

  @ApiProperty({ type: String, description: "세션 시작 'HH:mm'" })
  workingHourFr!: string;

  @ApiProperty({
    type: String,
    description: "세션 종료 'HH:mm' — 진행중이면 빈 문자열",
  })
  workingHourTo!: string;

  @ApiProperty({ type: String, description: "세션 작업시간 'HH:mm'" })
  totalWorkingHour!: string;

  @ApiProperty({ type: String })
  empName!: string;

  @ApiProperty({
    type: Number,
    description: '작업상태 (2000278001=작업중, 2000278004=종료)',
  })
  workStatus!: number;
}
