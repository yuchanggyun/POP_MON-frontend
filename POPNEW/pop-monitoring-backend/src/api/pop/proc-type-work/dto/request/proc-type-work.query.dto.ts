import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

/** GET /specs — 사양구조 목록 (코드헬프 2000165, Param1=FactUnit 필수) */
export class ProcTypeWorkSpecsQueryDto {
  @ApiProperty({ type: Number, description: '생산사업장 (FactUnit)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;
}

/** GET /models — 기종 목록 (코드헬프 2000166, Param1=FactUnit·Param2=SpecSeq 필수) */
export class ProcTypeWorkModelsQueryDto {
  @ApiProperty({ type: Number, description: '생산사업장 (FactUnit)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factUnit!: number;

  @ApiProperty({ type: Number, description: '사양구조 (SpecSeq)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  specSeq!: number;
}

/** GET /summary — 공정흐름별 공수집계 (evdm_TPDPOPDailyWorkMonthlyProcTypeQuery) */
export class ProcTypeWorkSummaryQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '생산사업장 (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  @ApiPropertyOptional({
    type: Number,
    description: '사양구조 SpecSeq (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specSeq?: number;

  @ApiPropertyOptional({
    type: Number,
    description: '기종 ModelSeq (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @ApiPropertyOptional({ type: String, description: '호기 (생략=전체)' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  serialNo?: string;

  @ApiPropertyOptional({
    type: String,
    description: "지정년월 'YYYYMM' (생략=전체 기간)",
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/)
  yearMonth?: string;
}
