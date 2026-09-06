import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { POP_LINE_KEYS } from '../../pop-work-entry.sp.util';
import type { PopLineKey } from '../../pop-work-entry.sp.util';

/** GET /zones — evdm_SPDPOPDailyWorkProcLocAllQuery */
export class PopZonesQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)', example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiPropertyOptional({ description: '워크센터(샵) 코드 (기본 0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  shopCode?: number;

  @ApiPropertyOptional({
    description: '라인 전용 페이지 키 (fe|cp-assy|cp-fab|rd|at). 지정 시 factUnit 무시',
    enum: ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'],
  })
  @IsOptional()
  @IsIn(POP_LINE_KEYS as readonly string[])
  line?: PopLineKey;
}

/** GET /workers — evdm_SPDPOPDailyWorkInit 2번째 결과셋 */
export class PopWorkersQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)', example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiPropertyOptional({
    description: '로그인 사용자 UserSeq (부서 기준 작업자 목록, 기본 env POP_WORKENTRY_USER_SEQ)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  userSeq?: number;

  @ApiPropertyOptional({
    description: '라인 전용 페이지 키 (fe|cp-assy|cp-fab|rd|at). 지정 시 factUnit 무시',
    enum: ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'],
  })
  @IsOptional()
  @IsIn(POP_LINE_KEYS as readonly string[])
  line?: PopLineKey;
}

/** GET /plans — evdm_SPDPOPDailyWorkModelSerialQuery */
export class PopPlansQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)', example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiProperty({ description: '작업구역 ProcLocSeq', example: 36 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procLocSeq!: number;

  @ApiPropertyOptional({ description: '제품(기종) ModelSeq (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  modelSeq?: number;

  @ApiPropertyOptional({ description: '생산계획번호 (완전일치, 빈값=전체)' })
  @IsOptional()
  @IsString()
  prodPlanNo?: string;

  @ApiProperty({ description: '생산계획시작일 From (YYYYMMDD)', example: '20260629' })
  @Matches(/^\d{8}$/, { message: 'startDate는 YYYYMMDD 형식이어야 합니다.' })
  startDate!: string;

  @ApiProperty({ description: '생산계획시작일 To (YYYYMMDD)', example: '20261231' })
  @Matches(/^\d{8}$/, { message: 'endDate는 YYYYMMDD 형식이어야 합니다.' })
  endDate!: string;

  @ApiPropertyOptional({
    description:
      '라인 전용 페이지 키 (fe|cp-assy|cp-fab|rd|at). factUnit/procLocSeq는 그대로 쓴다. ' +
      '계획별 실제 공정이상 존재 여부(HasProcError)는 이 값의 지정 여부와 무관하게 항상 ' +
      '함께 반환한다 (결함2 — 2026-09-06부터 통합/발주 페이지도 동일하게 재판정한다).',
    enum: ['fe', 'cp-assy', 'cp-fab', 'rd', 'at'],
  })
  @IsOptional()
  @IsIn(POP_LINE_KEYS as readonly string[])
  line?: PopLineKey;
}

/** GET /procs — evdm_SPDPOPDailyWorkProcQuery_AT */
export class PopProcsQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)', example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiProperty({ description: '작업구역 ProcLocSeq', example: 36 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procLocSeq!: number;

  @ApiProperty({ description: '생산계획 ProdPlanSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiPropertyOptional({ description: '공정 ProcSeq (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  procSeq?: number;

  @ApiPropertyOptional({ description: 'ModelSeq (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  modelSeq?: number;

  @ApiPropertyOptional({ description: '제작Lot/호기 SerialNo (빈값=전체)' })
  @IsOptional()
  @IsString()
  serialNo?: string;
}

/** GET /pbom — evdm_SPDPOPDailyWorkPBOMQuery (부품목록 팝업) */
export class PopPbomQueryDto {
  @ApiProperty({ description: '생산계획 ProdPlanSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiProperty({ description: '공정흐름 ProcTypeSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;
}

/** GET /proc-type-status — evdm_TPDPOPDailyWorkProcTypeWorkEndQuery (공정진행현황 팝업) */
export class PopProcTypeStatusQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT, 0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiPropertyOptional({ description: '기종 ModelSeq (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  modelSeq?: number;

  @ApiPropertyOptional({ description: '호기 (빈값=전체)' })
  @IsOptional()
  @IsString()
  serialNo?: string;

  @ApiPropertyOptional({ description: '사양구조 SpecSeq (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  specSeq?: number;

  @ApiPropertyOptional({
    description: '조회 시작월 YYYYMM (빈값=최근 1년 윈도우)',
    example: '202606',
  })
  @IsOptional()
  @Matches(/^\d{4}(0[1-9]|1[0-2])$/, { message: 'fromYm은 YYYYMM 형식이어야 합니다' })
  fromYm?: string;

  @ApiPropertyOptional({
    description: '조회 종료월 YYYYMM (빈값=최근 1년 윈도우). 해당 월 말일까지 포함',
    example: '202607',
  })
  @IsOptional()
  @Matches(/^\d{4}(0[1-9]|1[0-2])$/, { message: 'toYm은 YYYYMM 형식이어야 합니다' })
  toYm?: string;
}

/** GET /proc-flow-lookups — 사양구조/기종 검색형 드롭다운 소스 (독립화면 2003812) */
export class PopProcFlowLookupsQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (0=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiPropertyOptional({
    description: '사양구조 ItemClassSeq (0=전체) — 기종 목록 캐스케이드',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  specSeq?: number;
}

/** GET /proc-workers — evdm_SPDPOPDailyWorkerQry */
export class PopProcWorkersQueryDto {
  @ApiPropertyOptional({ description: '생산사업장 (기본 4=ATT)', example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  factUnit?: number;

  @ApiProperty({ description: '생산계획 ProdPlanSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  prodPlanSeq!: number;

  @ApiProperty({ description: '공정흐름 ProcTypeSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;

  @ApiProperty({ description: '공정 ProcSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procSeq!: number;
}
