import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { assertLookupSpWhitelisted } from './lookup.whitelist';

/** 코드도움 SP 호출 옵션 */
export interface CodeHelpCallOptions {
  codeHelpSeq: number;
  defQueryOption: number;
  keyword: string;
  pageCount: number;
  param1?: string;
  param2?: string;
  param3?: string;
  param4?: string;
  /** SP가 @UserSeq 를 선언하는 경우에만 바인딩 (Item 전용) */
  acceptsUserSeq?: boolean;
  userSeq?: number;
}

/** AS 화면 공통 회사 — 운영 단일법인 */
const LOOKUP_COMPANY_SEQ = 1;
const LOOKUP_LANGUAGE_SEQ = 1;

/**
 * 표준 코드도움 SP 실행 리포지토리.
 *
 * ★ 표준 코드도움 시그니처는 12개 파라미터만 공통 선언한다
 *   (@WorkingTag,@LanguageSeq,@CodeHelpSeq,@DefQueryOption,@CodeHelpType,@PageCount,
 *    @CompanySeq,@Keyword,@Param1~4). 그 외(@UserSeq/@PageSize/@SubConditionSql 등)는
 *   일부 SP에만 있어, 없는 SP에 바인딩하면 SQL이 8145로 거부한다. 따라서 공통 12개만
 *   바인딩하고 @UserSeq 는 이를 선언하는 SP(Item)에서만 추가한다.
 */
@Injectable()
export class SvcLookupRepository {
  constructor(private readonly mssql: MssqlService) {}

  async execCodeHelp(
    sp: string,
    opts: CodeHelpCallOptions,
  ): Promise<Record<string, unknown>[]> {
    assertLookupSpWhitelisted(sp);

    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, LOOKUP_LANGUAGE_SEQ);
    request.input('CodeHelpSeq', sql.Int, opts.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, opts.defQueryOption);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, opts.pageCount);
    request.input('CompanySeq', sql.Int, LOOKUP_COMPANY_SEQ);
    request.input('Keyword', sql.NVarChar(50), opts.keyword);
    request.input('Param1', sql.NVarChar(50), opts.param1 ?? '');
    request.input('Param2', sql.NVarChar(50), opts.param2 ?? '');
    request.input('Param3', sql.NVarChar(50), opts.param3 ?? '');
    request.input('Param4', sql.NVarChar(50), opts.param4 ?? '');
    if (opts.acceptsUserSeq) {
      // Item SP 전용 로그인정보 파라미터. 없으면 NULL(=전체) 로 동작.
      request.input('UserSeq', sql.Int, opts.userSeq ?? 0);
    }

    const result = await request.execute(sp);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}
