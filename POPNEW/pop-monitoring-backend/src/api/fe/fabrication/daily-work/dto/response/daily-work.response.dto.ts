import { ApiProperty } from '@nestjs/swagger';

export class FeFabricationWorkerDto {
  @ApiProperty({ type: Number })
  empSeq: number;

  @ApiProperty({ type: String })
  name: string;

  @ApiProperty({ type: Number, description: '금일 투입공수(h, 소수1자리)' })
  hours: number;
}

export class FeFabricationCardDto {
  @ApiProperty({ type: Number })
  workSeq: number;

  @ApiProperty({ type: String, description: '공정존 (본용접/화염교정/단품취부 등)' })
  zone: string;

  @ApiProperty({ type: String, description: "'1단'~'6단' | '보조레일' | '전체' | ''" })
  dan: string;

  @ApiProperty({ type: String, description: 'BaseProcess 세부 공정명' })
  procName: string;

  @ApiProperty({ type: String })
  modelName: string;

  @ApiProperty({ type: String })
  serialNo: string;

  @ApiProperty({ type: Number, description: 'WorkStatus 코드 (2000278001~005)' })
  workStatus: number;

  @ApiProperty({ type: String, description: '작업중/작업중단/퇴근/작업완료/작업대기' })
  statusLabel: string;

  @ApiProperty({ type: Number })
  workerCount: number;

  @ApiProperty({ type: Number, description: '카드 합계 투입공수(h)' })
  totalHours: number;

  @ApiProperty({ type: [FeFabricationWorkerDto] })
  workers: FeFabricationWorkerDto[];
}

export class FeFabricationSummaryDto {
  @ApiProperty({ type: Number, description: '실적 존재 공정존 수' })
  activeZones: number;

  @ApiProperty({ type: Number, description: '작업 호기 수(모델/호기 distinct)' })
  units: number;

  @ApiProperty({ type: Number, description: '작업 인원(EmpSeq distinct)' })
  workers: number;

  @ApiProperty({ type: Number, description: '총 투입공수(h)' })
  totalHours: number;
}

export class FeFabricationDailyWorkResponseDto {
  @ApiProperty({ type: String, description: '실제 표시 일자 YYYYMMDD' })
  date: string;

  @ApiProperty({ type: String, description: '요청 일자 YYYYMMDD' })
  requestedDate: string;

  @ApiProperty({
    type: Boolean,
    description: '금일 0건 → 최근 실적일 자동 폴백 여부',
  })
  autoFallback: boolean;

  @ApiProperty({ type: [FeFabricationCardDto] })
  cards: FeFabricationCardDto[];

  @ApiProperty({ type: FeFabricationSummaryDto })
  summary: FeFabricationSummaryDto;
}
