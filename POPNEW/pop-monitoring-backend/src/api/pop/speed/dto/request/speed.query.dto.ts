import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

/** GET /cycle-times, /bottlenecks — 사업부 + 기간 */
export class SpeedRangeQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '생산사업장 FactUnit (기본 2=CPT, 구화면 동일)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  factUnit?: number;

  @ApiPropertyOptional({ type: Number, description: '기간(일) 7~90, 기본 30' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(90)
  days?: number;
}

/** GET /weekly-trend — 사업부만 (기간 3개월 고정) */
export class SpeedFactUnitQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '생산사업장 FactUnit (기본 2=CPT)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  factUnit?: number;
}

/** GET /process-detail — 사업부 + 공정흐름 */
export class SpeedProcessDetailQueryDto extends SpeedFactUnitQueryDto {
  @ApiProperty({ type: Number, description: '공정흐름 ProcTypeSeq' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  procTypeSeq!: number;
}
