import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * AT 공정별 수량/상태 행 (evdm_SPDPOPDailyWorkProcQuery_AT).
 * plannedQty=계획수량(ProdQty), completedQty=완성수량(작업자 실적 합),
 * SP의 ActualQty 컬럼은 0 하드코딩이라 노출하지 않는다 — 실적수량은
 * 플랜 레벨(AtPlanRowResponseDto.actualQty)을 사용할 것.
 */
export class AtProcRowResponseDto {
  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  prodPlanNo!: string;

  @ApiProperty({ type: Number })
  procLocSeq!: number;

  @ApiProperty({ type: Number })
  modelSeq!: number;

  @ApiProperty({ type: String })
  modelName!: string;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  procTypeProcNo!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  procTypeSeq!: number | null;

  @ApiProperty({ type: String })
  procTypeName!: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  procSeq!: number | null;

  @ApiProperty({ type: String, description: '세부공정명 (AT_ 접두 포함)' })
  procName!: string;

  @ApiProperty({
    type: String,
    description:
      '진행상태: 작업중/부분진행/전체완료/완료/중단/자동종료/공정이상/미진행',
  })
  workStatusName!: string;

  @ApiProperty({ type: Boolean, description: '공정이상 여부' })
  procError!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  workingStDate!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  workingEndDate!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  startDate!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  totalWorkingHour!: string | null;

  @ApiProperty({ type: Number, description: '계획수량 (ProdQty)' })
  plannedQty!: number;

  @ApiProperty({
    type: Number,
    description: '완성수량 (작업자 실적 합, 미진행 시 0)',
  })
  completedQty!: number;
}
