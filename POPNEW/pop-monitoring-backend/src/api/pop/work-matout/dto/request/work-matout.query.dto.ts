// work-matout.query.dto.ts — 브리프 B/D표의 조회조건을 class-validator로.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

/** GET /rows — evdm_TPDPOPDailyWorkMatOutQuery (브리프 B표) */
export class WorkMatoutQueryDto {
  @ApiPropertyOptional({
    type: Number,
    description: '생산사업장 FactUnit (0/생략=전체)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  @ApiPropertyOptional({
    type: String,
    description:
      "작업일자 'YYYYMM' (6자리, 생략=당월) — SP가 6자리만 비교하므로 빈값은 사실상 0건이 되어 서버가 당월로 보정한다",
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: '작업일자는 YYYYMM(6자리) 형식이어야 합니다.' })
  workingDate?: string;

  @ApiPropertyOptional({ type: String, description: '작업지시번호 (부분일치)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  workOrderNo?: string;

  @ApiPropertyOptional({ type: String, description: '생산계획번호 (부분일치)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  prodPlanNo?: string;
}
