import { ApiProperty } from '@nestjs/swagger';

export class LeadTimeUnitDto {
  @ApiProperty({ type: Number })
  prodPlanSeq!: number;

  @ApiProperty({ type: String })
  serialNo!: string;

  @ApiProperty({ type: Number })
  modelSeq!: number;

  @ApiProperty({ type: String, description: '기종명 (_TDAUMinor)' })
  modelName!: string;

  @ApiProperty({ type: String, description: '첫 작업 시작일 yyyymmdd' })
  startDate!: string;

  @ApiProperty({ type: String, description: '완성일(완성확인 MAX) yyyymmdd' })
  completeDate!: string;

  @ApiProperty({ type: String, description: '완성월 yyyymm' })
  completeYm!: string;

  @ApiProperty({ type: Number, description: '실 리드타임 (일)' })
  actualDays!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: '계획 리드타임 (POP 계획 시작~종료, 없으면 null)',
  })
  plannedDays!: number | null;
}

export class LeadTimeModelSummaryDto {
  @ApiProperty({ type: Number })
  modelSeq!: number;

  @ApiProperty({ type: String })
  modelName!: string;

  @ApiProperty({ type: Number, description: '완성 호기 수' })
  units!: number;

  @ApiProperty({ type: Number })
  avgDays!: number;

  @ApiProperty({ type: Number, description: '중앙값 (nearest-rank)' })
  medianDays!: number;

  @ApiProperty({ type: Number, description: 'P90 (nearest-rank)' })
  p90Days!: number;

  @ApiProperty({ type: Number })
  maxDays!: number;

  @ApiProperty({ type: Number, nullable: true })
  avgPlannedDays!: number | null;

  @ApiProperty({ type: Number, nullable: true, description: '실적-계획 평균 편차' })
  avgGapDays!: number | null;
}

export class LeadTimeTrendPointDto {
  @ApiProperty({ type: String, description: '완성월 yyyymm' })
  ym!: string;

  @ApiProperty({ type: Number })
  units!: number;

  @ApiProperty({ type: Number })
  avgDays!: number;

  @ApiProperty({ type: Number })
  medianDays!: number;
}

/**
 * 제조리드타임 분석 응답 — 사업장별 이원 완성정의 (2026-07-16).
 * completionBasis: CPT(2)=완성확인(ChkInfo MAX(CompleteDate)) /
 * AT(4)·특장(3)=생산입고(WorkOrder⋈GoodIn MAX(InDate) — 완성확인 미적재 대체).
 * completedUnits는 해당 기준의 분석 모수 (음수 리드타임 제외 후).
 */
export class LeadTimeResponseDto {
  @ApiProperty({ type: Number })
  factUnit!: number;

  @ApiProperty({ enum: ['chkinfo', 'goodin'], description: '완성 산출 기준' })
  completionBasis!: 'chkinfo' | 'goodin';

  @ApiProperty({ type: String, description: '기준 표기용 라벨 (완성확인 | 생산입고)' })
  completionBasisLabel!: string;

  @ApiProperty({ type: Number })
  months!: number;

  @ApiProperty({ type: String, description: '조회 시작일 yyyymmdd (완성일 기준)' })
  fromYmd!: string;

  @ApiProperty({ type: Number, description: '완성 호기 수 (분석 모수)' })
  completedUnits!: number;

  @ApiProperty({
    type: Number,
    description: '음수 리드타임 제외 건수 (데이터 결함 — 정직 표기)',
  })
  excludedNegative!: number;

  @ApiProperty({ type: [LeadTimeUnitDto] })
  units!: LeadTimeUnitDto[];

  @ApiProperty({ type: [LeadTimeModelSummaryDto] })
  models!: LeadTimeModelSummaryDto[];

  @ApiProperty({ type: [LeadTimeTrendPointDto] })
  trend!: LeadTimeTrendPointDto[];
}
