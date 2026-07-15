import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PopInRateRowDto {
  @ApiProperty({ type: Number })
  bizUnit: number;

  @ApiProperty({ type: Number })
  specSeq: number;

  @ApiProperty({ type: Number })
  modelSeq: number;

  @ApiProperty({ type: String, description: '기종 (_TDAUMinor.MinorName)' })
  modelName: string;

  @ApiProperty({ type: String, description: '호기' })
  serialNo: string;

  @ApiPropertyOptional({ type: String, description: '공정1 공정흐름명' })
  procTypeName1: string | null;

  @ApiPropertyOptional({
    type: String,
    description: "공정1 입고완료율 원문 ('■■■ 45.2% ')",
  })
  inRate1: string | null;

  @ApiPropertyOptional({
    type: String,
    description: "공정1 입고수량 ('44/317')",
  })
  inQty1: string | null;

  @ApiPropertyOptional({ type: String })
  procTypeName2: string | null;

  @ApiPropertyOptional({ type: String })
  inRate2: string | null;

  @ApiPropertyOptional({ type: String })
  inQty2: string | null;

  @ApiPropertyOptional({ type: String })
  procTypeName3: string | null;

  @ApiPropertyOptional({ type: String })
  inRate3: string | null;

  @ApiPropertyOptional({ type: String })
  inQty3: string | null;

  @ApiPropertyOptional({ type: String })
  procTypeName4: string | null;

  @ApiPropertyOptional({ type: String })
  inRate4: string | null;

  @ApiPropertyOptional({ type: String })
  inQty4: string | null;

  @ApiPropertyOptional({ type: String })
  procTypeName5: string | null;

  @ApiPropertyOptional({ type: String })
  inRate5: string | null;

  @ApiPropertyOptional({ type: String })
  inQty5: string | null;
}

export class PopInRateResponseDto {
  @ApiProperty({ type: Number, description: '행 수' })
  total: number;

  @ApiProperty({
    type: [PopInRateRowDto],
    description: '기종명·호기 오름차순 (ERP 그리드 가시 순서)',
  })
  rows: PopInRateRowDto[];
}

export class PopInRateFactUnitDto {
  @ApiProperty({ type: Number })
  factUnit: number;

  @ApiProperty({ type: String })
  factUnitName: string;

  @ApiProperty({ type: Number })
  bizUnit: number;
}

export class PopInRateSpecDto {
  @ApiProperty({ type: Number })
  specSeq: number;

  @ApiProperty({ type: String })
  specName: string;

  @ApiProperty({ type: Number, description: '사업장 선택 시 목록 축소용' })
  bizUnit: number;
}

export class PopInRateModelDto {
  @ApiProperty({ type: Number })
  modelSeq: number;

  @ApiProperty({ type: String })
  modelName: string;

  @ApiProperty({ type: Number, description: '사업장 선택 시 목록 축소용' })
  bizUnit: number;
}

export class PopInRateFiltersResponseDto {
  @ApiProperty({ type: [PopInRateFactUnitDto] })
  factUnits: PopInRateFactUnitDto[];

  @ApiProperty({
    type: [PopInRateSpecDto],
    description: 'EVDM_TPDPOPInRate 에 존재하는 사양구조만',
  })
  specs: PopInRateSpecDto[];

  @ApiProperty({
    type: [PopInRateModelDto],
    description: 'EVDM_TPDPOPInRate 에 존재하는 기종만',
  })
  models: PopInRateModelDto[];
}
