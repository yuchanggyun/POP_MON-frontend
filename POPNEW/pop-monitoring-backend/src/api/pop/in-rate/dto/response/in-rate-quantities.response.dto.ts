import { ApiProperty } from '@nestjs/swagger';

export class PopInRateQtyRowDto {
  @ApiProperty({ type: Number })
  modelSeq: number;

  @ApiProperty({ type: String })
  serialNo: string;

  @ApiProperty({ type: String, description: '공정흐름명 (그리드 셀 매칭 키)' })
  procTypeName: string;

  @ApiProperty({ type: Number, description: '소요량 (SUM OrderQty)' })
  needQty: number;

  @ApiProperty({ type: Number, description: '납품량 (_TPUDelvItem 추적)' })
  delvQty: number;

  @ApiProperty({ type: Number, description: '입고량 (_TPUDelvInItem 추적)' })
  delvInQty: number;

  @ApiProperty({
    type: Number,
    description: '생산불출수량 (_TPDMMOutItem, 호기 작업지시×품목 귀속)',
  })
  outQty: number;
}

export class PopInRateQuantitiesResponseDto {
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

  @ApiProperty({ type: [PopInRateQtyRowDto] })
  rows: PopInRateQtyRowDto[];
}
