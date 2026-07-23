import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * GET /api/svc/repair-result — 서비스정비처리결과 조회조건.
 * evdm_SSIASCustWorkOrderResultQuery 의 유일한 입력필터(DataBlock1/RecvSeq)를 그대로 반영.
 * 필터가 없으면 SP가 WHERE RecvSeq=0 으로 0건 반환 — 대량조회 방지를 위해 프론트도 필수값으로 강제.
 */
export class RepairResultQueryDto {
  @ApiProperty({ type: Number, description: '접수 시퀀스 (RecvSeq) — 필수' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recvSeq!: number;

  @ApiPropertyOptional({
    type: Number,
    description: '조회 사용자 시퀀스 (UserSeq, 생략 시 0)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  userSeq?: number;
}
