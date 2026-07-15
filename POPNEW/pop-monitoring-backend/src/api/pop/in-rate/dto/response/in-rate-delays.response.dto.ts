import { ApiProperty } from '@nestjs/swagger';

export class PopInRateDelayRowDto {
  @ApiProperty({ type: Number })
  modelSeq: number;

  @ApiProperty({ type: String, description: '기종명 (_TDAUMinor)' })
  modelName: string;

  @ApiProperty({ type: String })
  serialNo: string;

  @ApiProperty({ type: String, description: '자재가 귀속된 공정흐름명' })
  procTypeName: string;

  @ApiProperty({ type: Number })
  itemSeq: number;

  @ApiProperty({ type: String })
  itemNo: string;

  @ApiProperty({ type: String })
  itemName: string;

  @ApiProperty({ type: Number, description: '소요량' })
  needQty: number;

  @ApiProperty({ type: Number, description: '납품량' })
  delvQty: number;

  @ApiProperty({ type: Number, description: '입고량' })
  delvInQty: number;

  @ApiProperty({ type: Number, description: '생산불출량' })
  outQty: number;

  @ApiProperty({ type: Number, description: '구매요청량 (BOMHub 추적)' })
  poReqQty: number;

  @ApiProperty({
    type: Number,
    description: '발주량 — 미입고 판정의 전제 (회사 룰: 발주분만 미입고 관리)',
  })
  poQty: number;

  @ApiProperty({ type: Number, description: '입고부족 = max(0, 소요-입고)' })
  shortQty: number;

  @ApiProperty({ type: Number, description: '불출부족 = max(0, 소요-불출)' })
  shortOutQty: number;

  @ApiProperty({
    enum: ['unreceived', 'req_pending', 'po_pending', 'unissued'],
    description:
      '지연 카테고리 (회사 룰 4종) — unreceived: 발주O&입고<소요(미입고), ' +
      'req_pending: 발주0·요청0&구매예정일 경과(미입고 예상-요청 미실시), ' +
      'po_pending: 발주0·요청O&구매예정일 경과(미입고 예상-발주 미실시), ' +
      'unissued: 입고충족&불출<소요(미불출)',
  })
  category: 'unreceived' | 'req_pending' | 'po_pending' | 'unissued';

  @ApiProperty({
    type: String,
    description:
      "구매예정일자 'YYYYMMDD' = 공정계획시작일 − 리드타임(특장21/그외5 + 도장조정)",
  })
  requestDate: string;

  @ApiProperty({
    type: Number,
    description:
      '구매요청 마감 경과일 = 기준일 − 구매예정일자 (미도래면 0 이하)',
  })
  reqOverdueDays: number;

  @ApiProperty({ type: String, description: "공정흐름 계획 시작일 'YYYYMMDD'" })
  flowSrt: string;

  @ApiProperty({ type: String, description: "공정흐름 계획 종료일 'YYYYMMDD'" })
  flowEnd: string;

  @ApiProperty({
    type: Number,
    description: '지연 경과일 = 기준일 - 공정 계획시작일',
  })
  delayDays: number;
}

export class PopInRateDelaysResponseDto {
  @ApiProperty({ enum: ['ready', 'computing', 'error'] })
  status: 'ready' | 'computing' | 'error';

  @ApiProperty({ type: String, nullable: true, description: 'ISO 산출 시각' })
  computedAt: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "기준일 'YYYYMMDD' (null = 현재/최신)",
  })
  asOf: string | null;

  @ApiProperty({ type: [PopInRateDelayRowDto] })
  rows: PopInRateDelayRowDto[];
}
