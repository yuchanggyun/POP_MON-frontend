import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

/**
 * GET /api/svc/shipment — 제품출하내역 조회 (PgmSeq 2002618).
 * 원 SP EVDM_SSLInvoiceItemInfoQuery2 의 OPENXML(/ROOT/DataBlock1) 필터 중
 * 실사용 빈도가 높은 핵심 필드만 노출한다(전체 31개 필드 중 일부 — report 참조).
 */
export class ShipmentQueryDto {
  @ApiPropertyOptional({ type: String, description: "거래명세서일 시작 'YYYYMMDD' (필수)" })
  @IsString()
  @Matches(/^\d{8}$/)
  invoiceDateFr!: string;

  @ApiPropertyOptional({ type: String, description: "거래명세서일 종료 'YYYYMMDD' (필수)" })
  @IsString()
  @Matches(/^\d{8}$/)
  invoiceDateTo!: string;

  @ApiPropertyOptional({ type: Number, description: '사업부문 (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  bizUnit?: number;

  @ApiPropertyOptional({ type: String, description: '거래처번호 (앞자리 일치)' })
  @IsOptional()
  @IsString()
  custNo?: string;

  @ApiPropertyOptional({ type: String, description: '품번 (부분 일치)' })
  @IsOptional()
  @IsString()
  itemNo?: string;

  @ApiPropertyOptional({ type: String, description: '거래명세서번호 (앞자리 일치)' })
  @IsOptional()
  @IsString()
  invoiceNo?: string;

  @ApiPropertyOptional({ type: String, description: '호기(SerialNo) (앞자리 일치)' })
  @IsOptional()
  @IsString()
  serialNo?: string;

  @ApiPropertyOptional({ type: String, description: 'LOT NO (앞자리 일치) — SP 필드명 ItemClassName' })
  @IsOptional()
  @IsString()
  lotNo?: string;

  @ApiPropertyOptional({ type: String, description: '계약번호(PJTNo, 앞자리 일치)' })
  @IsOptional()
  @IsString()
  contractNo?: string;

  @ApiPropertyOptional({ type: Number, description: '출고구분코드 (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  umOutKind?: number;

  @ApiPropertyOptional({
    type: String,
    description: "납품확정여부 — '0'=전체(기본), '1'=미확정만",
  })
  @IsOptional()
  @IsIn(['0', '1'])
  isDelvCfm?: string;

  @ApiPropertyOptional({ type: String, description: '굴삭기 호기 (앞자리 일치)' })
  @IsOptional()
  @IsString()
  excavatorHogi?: string;

  @ApiPropertyOptional({ type: String, description: '소유자(Owner) (앞자리 일치)' })
  @IsOptional()
  @IsString()
  owner?: string;
}
