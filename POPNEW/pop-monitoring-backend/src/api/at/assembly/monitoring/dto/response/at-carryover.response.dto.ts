import { ApiProperty } from '@nestjs/swagger';

/**
 * 이월(윈도우 밖 미완료) 처리 요약 — 사용자 결정 2026-07-13:
 * 기준일(마지막 POP 작업활동일, 없으면 계획일)이 60일 이내면 살아있는
 * 이월로 대기 뷰에 포함, 넘으면 fossil로 제외하고 카운트/목록만 노출.
 */
export class AtCarryoverSummaryDto {
  @ApiProperty({ type: Number, description: '신선윈도우 일수 (계획일 기준)' })
  freshWindowDays!: number;

  @ApiProperty({ type: Number, description: 'fossil 무활동 컷 일수' })
  idleCutoffDays!: number;

  @ApiProperty({ type: String, description: 'fossil 컷 기준일 (yyyymmdd)' })
  cutoffYmd!: string;

  @ApiProperty({
    type: Number,
    description: '살아있는 이월 플랜 수 (distinct, 대기 뷰 포함분)',
  })
  carryoverLivePlanCount!: number;

  @ApiProperty({ type: Number, description: 'fossil 플랜 수 (distinct)' })
  fossilPlanCount!: number;

  @ApiProperty({ type: Number, description: 'fossil plan×loc 행 수' })
  fossilRowCount!: number;
}

/** fossil 플랜 목록 행 (distinct 플랜 단위 — 토글 목록용) */
export class AtCarryoverFossilPlanDto {
  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  prodPlanNo!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '계획일 (플랜번호 yyyymmdd — 패턴 불일치 시 null)',
  })
  planDate!: string | null;

  @ApiProperty({ type: String })
  modelName!: string;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiProperty({ type: Number })
  plannedQty!: number;

  @ApiProperty({
    type: String,
    description: '종합상태 (로케이션별 상이 시 우선순위 집계)',
  })
  workStatusName!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: '마지막 POP 작업활동일 (yyyymmdd, 작업기록 없으면 null)',
  })
  lastActivityDate!: string | null;

  @ApiProperty({
    type: Number,
    description: '기준일(활동일∨계획일) 대비 무활동 경과일',
  })
  idleDays!: number;

  @ApiProperty({
    type: [Number],
    description: '플랜이 등록된 로케이션 ProcLocSeq 목록',
  })
  procLocSeqs!: number[];
}
