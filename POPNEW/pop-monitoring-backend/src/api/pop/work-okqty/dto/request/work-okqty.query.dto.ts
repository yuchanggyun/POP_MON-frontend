// work-okqty.query.dto.ts — 브리프 B/D표의 조회조건을 class-validator로.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

/**
 * GET /rows — evdm_TPDPOPDailyWorkOKQtyQuery 조회조건.
 * WorkingDate는 SP가 SUBSTRING(,1,6) 비교하는 YYYYMM 6자리 (브리프 B표).
 * 전부 optional — 미지정 시 서비스 레이어에서 ISNULL 등가값(0/'')으로 채운다.
 */
export class WorkOkqtyQueryDto {
  @ApiPropertyOptional({ type: Number, description: '생산사업장 (FactUnit)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  @ApiPropertyOptional({
    type: String,
    description: "작업일자 'YYYYMM' 6자리 (미지정 시 0건)",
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
