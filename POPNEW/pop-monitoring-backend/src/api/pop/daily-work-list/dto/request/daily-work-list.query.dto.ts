// daily-work-list.query.dto.ts — 브리프 B/D표: 실효 필터 4개(FactUnit/SpecSeq/ModelSeq/SerialNo)만.
// 날짜류 9개 파라미터(StartDate/EndDate 등)는 SP 본문에서 미사용(dead) — 입력 UI/DTO 자체를 만들지 않는다.
import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/** GET /tab1 — 공정일정조회 (evdm_TPDPOPDailyWorkQuery, SSNew) */
export class DailyWorkListTab1QueryDto {
  @ApiProperty({ type: Number, description: '생산사업장 FactUnit (필수)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;

  @ApiPropertyOptional({
    type: Number,
    description: '사양구조 SpecSeq (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specSeq?: number;

  @ApiPropertyOptional({
    type: Number,
    description: '기종 ModelSeq (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @ApiPropertyOptional({ type: String, description: '호기 SerialNo (생략=전체)' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  serialNo?: string;
}

/**
 * GET /tab2 — 공정작업단계조회 (evdm_TPDPOPDailyWorkProdPlanQuery, SSNew2)
 * 필드 구성은 Tab1과 동일하나, FactUnit 단일 필터만으로 resultset[2]가 200,532행에
 * 달해(브리프 H 성능 경고) ModelSeq 또는 SerialNo 중 최소 1개를 서비스단에서 강제한다
 * (assertTab2FilterRequired — 게이트 ②).
 */
export class DailyWorkListTab2QueryDto extends DailyWorkListTab1QueryDto {}

/** 게이트 ②: Tab2는 ModelSeq 또는 SerialNo 중 1개 이상 필수 — 없으면 400. */
export function assertTab2FilterRequired(
  query: DailyWorkListTab2QueryDto,
): void {
  const hasModel = typeof query.modelSeq === 'number' && query.modelSeq > 0;
  const hasSerial =
    typeof query.serialNo === 'string' && query.serialNo.trim() !== '';
  if (!hasModel && !hasSerial) {
    throw new BadRequestException('기종 또는 호기를 지정하세요.');
  }
}
