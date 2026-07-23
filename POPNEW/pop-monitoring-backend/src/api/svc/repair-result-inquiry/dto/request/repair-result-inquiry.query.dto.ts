import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * GET /api/svc/repair-result-inquiry 쿼리 파라미터.
 * evdm_SSIASCustWorkOrderResultListQuery(PgmSeq 2003326) OPENXML DataBlock1 필터에 대응.
 * ⚠ SP 소스 실측: ItemNo는 OPENXML로 파싱되지만 WHERE 절에서 전혀 사용되지 않는
 * 죽은 필터(dead filter)라 이 DTO에는 의도적으로 포함하지 않았다.
 */
export class RepairResultInquiryQueryDto {
  @ApiPropertyOptional({ type: Number, description: '고객 CustSeq (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  custSeq?: number;

  @ApiPropertyOptional({ type: String, description: '접수번호 (LIKE 부분일치)' })
  @IsOptional()
  @IsString()
  recvNo?: string;

  @ApiPropertyOptional({ type: Number, description: '사업장 BizUnit (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  bizUnit?: number;

  @ApiPropertyOptional({ type: String, description: "완료일(FinishDate) 시작 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  finishDateFrom?: string;

  @ApiPropertyOptional({ type: String, description: "완료일(FinishDate) 종료 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  finishDateTo?: string;

  @ApiPropertyOptional({ type: String, description: "작업지시일(WorkOrderDate) 시작 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  workOrderDateFrom?: string;

  @ApiPropertyOptional({ type: String, description: "작업지시일(WorkOrderDate) 종료 'YYYYMMDD'" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{8}$/)
  workOrderDateTo?: string;
}
