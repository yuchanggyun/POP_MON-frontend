import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 납기 지연 리스크 (규칙 v1 — 2026-07-13):
 * 기준선 T=18일(완주 소요일 P90 실측), 스텝진행률과 2차원 판정.
 * level null = 산정 제외(완료행).
 * (설계: docs/superpowers/specs/2026-07-13-at-plans-delivery-risk-design.md)
 */
export class AtPlanDeliveryRiskDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    enum: ['risk', 'warn', 'ok'],
    description: '위험(risk)/주의(warn)/정상(ok) — null=완료행 제외',
  })
  level!: 'risk' | 'warn' | 'ok' | null;

  @ApiProperty({ type: Number, description: '계획일 기준 경과일' })
  elapsedDays!: number;

  @ApiProperty({ type: Number, description: '완료 공정 스텝 수' })
  doneSteps!: number;

  @ApiProperty({ type: Number, description: '전체 공정 스텝 수' })
  totalSteps!: number;

  @ApiProperty({
    type: Number,
    description: 'v2 로트수량(계획 대수) — 우선순위 가중',
  })
  lotQty!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'v2 표준공수 기반 기대 소요일(표준합×0.70/8h) — 미등록 null',
  })
  stdExpectedDays!: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    description: 'v2 표준 대비 배수(경과일/기대일) — 기대일 없으면 null',
  })
  stdRatio!: number | null;

  @ApiProperty({
    type: Number,
    description: 'v2 조치 우선순위 점수(레벨 우선 + 경과 + 로트수량 가중)',
  })
  priorityScore!: number;
}

export class AtDeliveryBaselineDto {
  @ApiProperty({ type: Number })
  median!: number;

  @ApiProperty({ type: Number })
  p80!: number;

  @ApiProperty({ type: Number })
  p90!: number;

  @ApiProperty({ type: Number, description: '기준선 산정 표본 수 (완주 플랜)' })
  sampleN!: number;
}

export class AtDeliveryRiskCountsDto {
  @ApiProperty({ type: Number })
  risk!: number;

  @ApiProperty({ type: Number })
  warn!: number;

  @ApiProperty({ type: Number })
  ok!: number;

  @ApiProperty({ type: Number, description: '산정 제외(완료행) 수' })
  excluded!: number;
}

export class AtDeliverySummaryDto {
  @ApiProperty({ type: AtDeliveryBaselineDto })
  baselineDays!: AtDeliveryBaselineDto;

  @ApiProperty({ type: Number, description: '기대 완주선 (일, P90)' })
  thresholdDays!: number;

  @ApiProperty({ type: AtDeliveryRiskCountsDto })
  riskCounts!: AtDeliveryRiskCountsDto;
}
