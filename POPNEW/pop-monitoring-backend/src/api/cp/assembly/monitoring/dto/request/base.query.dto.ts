import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class MonitoringBaseQueryDto {
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;
}

export type MonitoringQueryWithFactUnit<
  T extends MonitoringBaseQueryDto = MonitoringBaseQueryDto,
> = T & {
  factUnit: number;
};
