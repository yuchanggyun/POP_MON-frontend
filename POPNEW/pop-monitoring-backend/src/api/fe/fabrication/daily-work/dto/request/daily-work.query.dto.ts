import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

export class FeFabricationDailyWorkQueryDto {
  @ApiPropertyOptional({
    type: String,
    description: '조회 일자 YYYY-MM-DD (미지정 = 금일, 금일 0건 시 최근 실적일 자동 폴백)',
    example: '2026-07-03',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date는 YYYY-MM-DD 형식이어야 합니다.',
  })
  date?: string;
}
