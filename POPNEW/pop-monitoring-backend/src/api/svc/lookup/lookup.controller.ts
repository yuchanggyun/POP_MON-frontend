import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { LookupResult, SvcLookupService } from './lookup.service';

/** 쿼리스트링 문자열 → 정수 (없으면 undefined) */
function toInt(v: string | undefined): number | undefined {
  if (v == null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : undefined;
}

/**
 * 서비스(AS) 입력화면 공통 CODEHELP lookup — 조회 전용.
 * 프론트 코드값 입력(콤보/검색팝업)의 데이터 소스. 모든 SP는 `WorkingTag='Q'` 읽기전용이며
 * lookup.whitelist 의 화이트리스트로 호출을 제한한다(미등재 차단).
 *
 * ⚠ 라우트 순서: 정적 경로(combo/siasclass)를 `:code` 앞에 선언해야 파라미터 라우트에 삼켜지지 않는다.
 */
@ApiTags('SVC lookup')
@Controller('/api/svc/lookup')
export class SvcLookupController {
  constructor(private readonly service: SvcLookupService) {}

  /** 고정콤보 (기타코드) — U|S / MajorSeq */
  @Get('combo')
  @ApiOperation({ summary: '고정콤보 코드도움 (UMinor/SMinor, MajorSeq 기반)' })
  combo(
    @Query('table') table: string,
    @Query('major') major: string,
  ): Promise<LookupResult> {
    return this.service.combo(table, toInt(major) ?? 0);
  }

  /** AS 분류 종속조회 (대1/중2/소3) */
  @Get('siasclass')
  @ApiOperation({ summary: 'AS 분류 종속조회 (대/중/소)' })
  siasclass(
    @Query('level') level: string,
    @Query('parent') parent: string,
  ): Promise<LookupResult> {
    return this.service.siasClass(toInt(level) ?? 0, parent);
  }

  /** 코드도움 조회 — code 별 SP 매핑 */
  @Get(':code')
  @ApiOperation({ summary: '코드도움 조회 (cust/item/emp/dept/...)' })
  lookup(
    @Param('code') code: string,
    @Query() query: Record<string, string>,
  ): Promise<LookupResult> {
    return this.service.lookup(code, {
      keyword: query.keyword,
      param1: query.param1,
      param2: query.param2,
      param3: query.param3,
      param4: query.param4,
      pageCount: toInt(query.pageCount),
      codeHelpSeq: toInt(query.codeHelpSeq),
      defQueryOption: toInt(query.defQueryOption),
      userSeq: toInt(query.userSeq),
    });
  }
}
