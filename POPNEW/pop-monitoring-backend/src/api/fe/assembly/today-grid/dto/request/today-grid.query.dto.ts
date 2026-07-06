import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class FeTodayGridQueryDto {
  @ApiPropertyOptional({ type: Number, description: '공장단위 (기본값: 3)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;
}

export type FeTodayGridQueryWithFactUnit = FeTodayGridQueryDto & {
  factUnit: number;
};
