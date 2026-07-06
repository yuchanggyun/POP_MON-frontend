import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsInt, Min, IsString } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { MonitoringBaseQueryDto } from './base.query.dto';

export class MonitoringUnitListQueryDto extends MonitoringBaseQueryDto {
  @ApiPropertyOptional({ type: String, example: '202512' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : String(value).trim(),
  )
  @IsString()
  prodPlanMonth?: string;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  prodPlanSeq?: number;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : String(value).trim(),
  )
  @IsString()
  serialNo?: string;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specSeq?: number;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : String(value).trim(),
  )
  @IsString()
  workingEndDate?: string;
}

export type MonitoringUnitListQueryWithDefaults = MonitoringUnitListQueryDto & {
  factUnit: number;
  prodPlanMonth: string;
  modelSeq: number;
  serialNo: string;
};
