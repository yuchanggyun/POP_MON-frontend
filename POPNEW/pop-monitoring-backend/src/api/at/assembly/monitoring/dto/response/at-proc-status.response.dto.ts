import { ApiProperty } from '@nestjs/swagger';
import { AtCarryoverSummaryDto } from './at-carryover.response.dto';
import { AtDeliverySummaryDto } from './at-delivery.response.dto';
import { AtLocationResponseDto } from './at-location.response.dto';
import { AtPlanRowResponseDto } from './at-plan-row.response.dto';
import { AtProcRowResponseDto } from './at-proc-row.response.dto';

/**
 * AT 수량/진행상태 종합 응답.
 * live 플랜(신선윈도우 내 미완료/금일 시작 + 60일 무활동 컷 이내의
 * 살아있는 이월)만 공정 상세를 포함한다. fossil은 carryover 요약으로만.
 */
export class AtProcStatusResponseDto {
  @ApiProperty({ type: String, description: '생성 시각 (ISO)' })
  generatedAt!: string;

  @ApiProperty({ type: String, description: '플랜 조회 시작일 (yyyymmdd)' })
  windowStart!: string;

  @ApiProperty({ type: String, description: '플랜 조회 종료일 (yyyymmdd)' })
  windowEnd!: string;

  @ApiProperty({ type: [AtLocationResponseDto] })
  locations!: AtLocationResponseDto[];

  @ApiProperty({
    type: [AtPlanRowResponseDto],
    description: '로케이션별 활성 생산계획 (계획/실적수량 포함)',
  })
  plans!: AtPlanRowResponseDto[];

  @ApiProperty({
    type: [AtProcRowResponseDto],
    description: '활성 플랜의 공정별 수량/상태 (계획/완성수량 포함)',
  })
  procs!: AtProcRowResponseDto[];

  @ApiProperty({
    type: AtCarryoverSummaryDto,
    description: '이월 처리 요약 (60일 무활동 fossil 컷 — 목록은 별도 API)',
  })
  carryover!: AtCarryoverSummaryDto;

  @ApiProperty({
    type: AtDeliverySummaryDto,
    description: '납기 지연 리스크 요약 (규칙 v1 — 기준선/카운트)',
  })
  delivery!: AtDeliverySummaryDto;
}
