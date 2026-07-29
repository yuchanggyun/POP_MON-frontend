// mm-out-req-item-status.query.dto.ts
// 원화면 2003412 조회조건은 4개뿐이다 (요청일 From/To · 작업지시번호 · 생산사업장).
// SP XML 계약 자체는 2002757과 같은 계열이나, 원화면에 없는 조건은 노출하지 않는다(1:1 재현).
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const YMD = /^\d{8}$/;
const YMD_MSG = { message: '일자는 YYYYMMDD(8자리) 형식이어야 합니다.' };

export class MmOutReqItemStatusQueryDto {
  @ApiPropertyOptional({
    description: '요청일 시작 YYYYMMDD',
    example: '20260701',
  })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  reqDate?: string;

  @ApiPropertyOptional({
    description: '요청일 종료 YYYYMMDD',
    example: '20260731',
  })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  reqDateTo?: string;

  @ApiPropertyOptional({ description: '작업지시번호' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  workOrderNo?: string;

  @ApiPropertyOptional({ description: '생산사업장 FactUnit (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  /* --- 페이징 파라미터는 폐지됐다 (S-10) ------------------------------- */
  //
  // 이 SP는 살아있는 `ORDER BY`가 **1개(`ORDER BY ITEMNO`)뿐**이다(실측 .206/evdm).
  // 자재번호는 유일키가 아니므로 동률이 남고, 동률 구간의 순서는 실행마다 달라질 수 있다.
  // → 페이지마다 재실행하면 동률 구간에서 중복·누락이 난다. 2002757과 원인이 같다.
  //
  // 새 계약: 조회 1회 = SP 1회. 표시 분할은 화면이 한다. `page`가 오면 400.
}
