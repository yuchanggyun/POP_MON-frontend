// plan-result.query.dto.ts — 브리프 B/D표의 조회조건을 class-validator로.
import { BadRequestException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

/** GET /rows — 본조회 evdm_SPDPOPProcPlanResultQuery (브리프 B/D표) */
export class PlanResultRowsQueryDto {
  @ApiPropertyOptional({ type: String, description: '생산계획번호 (정확일치, 생략=전체)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  prodPlanNo?: string;

  @ApiPropertyOptional({ type: Number, description: '생산사업장 (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  @ApiPropertyOptional({ type: String, description: '작업시작일자 YYYYMMDD (생략=전체기간)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/, { message: '작업시작일자는 YYYYMMDD 형식이어야 합니다.' })
  srtDate?: string;

  @ApiPropertyOptional({ type: String, description: '작업종료일자 YYYYMMDD (생략=전체기간)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/, { message: '작업종료일자는 YYYYMMDD 형식이어야 합니다.' })
  endDate?: string;

  @ApiPropertyOptional({ type: Number, description: '공정템플릿 (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  templateSeq?: number;

  @ApiPropertyOptional({ type: Number, description: '공정흐름유형 (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  procTypeSeq?: number;

  /**
   * 기준일조건 — SP 소스상 2000282001(시작일자기준)/2000282002(종료일자기준) 외의
   * 값이면 WHERE 최종 절이 항상 거짓이 되어 무조건 0건 (브리프 §H "ifDate 필수 게이트").
   * 웹 폼에서 필수 select로 강제한다.
   */
  @ApiPropertyOptional({ type: String, description: '기준일조건 (2000282001=시작일자기준/2000282002=종료일자기준)' })
  @IsIn(['2000282001', '2000282002'], {
    message: 'ifDate는 2000282001 또는 2000282002여야 합니다.',
  })
  ifDate!: string;
}

/** GET /aux-rows — 보조조회 evdm_SPDPOPProcPlanQuery (브리프 B/C-2표) */
export class PlanResultAuxRowsQueryDto {
  @ApiPropertyOptional({ type: String, description: '생산계획번호 (부분일치, 생략=전체)' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  prodPlanNo?: string;

  /**
   * 브리프 B표: 마스터 SP는 FactUnit에 ISNULL이 없어 생략 시 SP가 NULL을 그대로 받는다.
   * 그러므로 이 필드는 DTO에서 선택값으로 두고, 값이 있을 때만 envelope에 채운다
   * (proc.repository의 조건부 필드 부여 참조).
   */
  @ApiPropertyOptional({ type: Number, description: '생산사업장 (생략=SP 기본 동작)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  /**
   * 브리프 B표: 마스터 SP의 SrtDate/EndDate는 ISNULL이 없어 생략 시
   * `SP.SrtDate >= NULL`이 되어 사실상 전량 0건 — 웹 폼에서 필수로 강제한다.
   */
  @ApiPropertyOptional({ type: String, description: '기간 시작일 YYYYMMDD (사실상 필수)' })
  @IsString()
  @Matches(/^\d{8}$/, { message: '기간 시작일은 YYYYMMDD 형식이어야 합니다.' })
  srtDate!: string;

  @ApiPropertyOptional({ type: String, description: '기간 종료일 YYYYMMDD (사실상 필수)' })
  @IsString()
  @Matches(/^\d{8}$/, { message: '기간 종료일은 YYYYMMDD 형식이어야 합니다.' })
  endDate!: string;

  @ApiPropertyOptional({ type: Number, description: '기종 (0/생략=전체, §6 컨트롤 대응 미확인)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  modelSeq?: number;

  @ApiPropertyOptional({ type: Number, description: '품목분류 (0/생략=전체, §6 컨트롤 대응 미확인)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  itemClassSeq?: number;
}

/** 일자 범위형 화면에서 사용: 역전 시 400 (사용자 문구는 4xx로). */
export function assertDateRange(from: string, to: string): void {
  if (from > to) {
    throw new BadRequestException('시작일이 종료일보다 늦을 수 없습니다.');
  }
}
