import { ApiProperty } from '@nestjs/swagger';
import { AtLocationResponseDto } from './at-location.response.dto';
import { AtPlanRowResponseDto } from './at-plan-row.response.dto';
import { AtProcRowResponseDto } from './at-proc-row.response.dto';

/**
 * AT 수량/진행상태 종합 응답.
 * 활성 플랜(작업중/공정이상/부분진행 또는 금일 시작)만 공정 상세를 포함한다.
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
}
