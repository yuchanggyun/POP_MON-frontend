import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

/** 사업부(공장단위) — 교차 사업부 화면이므로 명시 필수 (기본값 없음) */
export class MonitorWaitingQueryDto {
  @ApiProperty({ type: Number, description: '공장단위 (2=CP, 3=FE, 4=AT)' })
  @Type(() => Number)
  @IsInt()
  @IsIn([2, 3, 4])
  factUnit!: number;
}
