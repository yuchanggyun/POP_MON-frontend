import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min, MaxLength } from 'class-validator';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/**
 * PUT /api/svc/warranty-period/:assureSeq 요청 바디.
 * evdm_SSIASAssureSave의 UPDATE 분기(WorkingTag='U')가 실제로 갱신하는 5개 컬럼만 노출한다
 * (AssureDateFr/To, Remark, BuyerSellDate, BuyerCustSeq — SP 소스 실측, INSERT 분기는 주석
 * 처리되어 사용 불가). 쓰기 게이트 OFF 상태이므로 이 DTO는 현재 폼 검증에만 쓰이고
 * 컨트롤러는 실행 전에 항상 403을 반환한다.
 */
export class UpdateWarrantyDto {
  @ApiPropertyOptional({ description: '보증시작일 YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  assureDateFr?: string;

  @ApiPropertyOptional({ description: '보증종료일 YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  assureDateTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remark?: string;

  @ApiPropertyOptional({ description: 'Buyer 판매일 YYYYMMDD' })
  @IsOptional()
  @trim()
  @Matches(/^\d{8}$/)
  buyerSellDate?: string;

  @ApiPropertyOptional({ description: 'Buyer 거래처 CustSeq' })
  @IsOptional()
  @trim()
  @Matches(/^\d+$/)
  buyerCustSeq?: string;

  /** 세션 사용자(감사 귀속) — E2 개방 전 수정 FIX2. 프론트가 서버 컴포넌트에서 세션을 읽어
   * 채운다. 미지정 시 리포지토리가 0으로 기본 처리(기존 동작과 동일, 안전 기본값). */
  @ApiPropertyOptional({ description: '세션 사용자 UserSeq (감사 귀속)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  userSeq?: number;
}
