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

  @ApiProperty({ type: Number, description: '생산불출량 (참고 — 판정 미사용)' })
  outQty: number;

  @ApiProperty({ type: Number, description: '부족수량 = max(0, 소요-입고)' })
  shortQty: number;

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
