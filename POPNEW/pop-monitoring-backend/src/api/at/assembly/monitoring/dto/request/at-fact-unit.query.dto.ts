import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AtFactUnitQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '공장단위 (기본값: 4 — AT 브레이커 라인)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;
}

export type AtFactUnitQueryWithFactUnit = AtFactUnitQueryDto & {
  factUnit: number;
};
