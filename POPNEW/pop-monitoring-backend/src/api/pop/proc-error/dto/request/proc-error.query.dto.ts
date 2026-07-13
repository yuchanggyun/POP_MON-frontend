import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { Type } from 'class-transformer';

/** GET /dashboard — 공정이상 대시보드 (evdm_SPDPOPProcErrorListQuery 기반) */
export class ProcErrorDashboardQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '생산사업장 (0/생략=전체, -1=미연결 고아, >0=해당 사업장)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-1)
  factUnit?: number;

  @ApiPropertyOptional({ type: String, description: "발생일 시작 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  from?: string;

  @ApiPropertyOptional({ type: String, description: "발생일 종료 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  to?: string;
}
