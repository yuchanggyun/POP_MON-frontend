import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { StdWorktimeQueryDto } from './dto/request';
import { FactUnitRow, StdWorktimeRepository } from './std-worktime.repository';
import {
  RawStdWorktimeRow,
  STD_WORKTIME_PGM_SEQ,
  STD_WORKTIME_SP_WHITELIST,
  StdWorktimeRow,
  StdWorktimeWhitelistedSp,
  assertStdWorktimeSpWhitelisted,
  buildEnvelope,
  isStdWorktimeOrderBySp156Error,
  mapStdWorktimeRow,
} from './std-worktime.util';

@Injectable()
export class StdWorktimeProcRepository extends StdWorktimeRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(StdWorktimeProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체) */
  private async execEnvelopeSp(
    spName: StdWorktimeWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertStdWorktimeSpWhitelisted(spName);
    const entry = STD_WORKTIME_SP_WHITELIST[spName];
    if (!('serviceSeq' in entry)) {
      throw new Error(`Not an envelope SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildEnvelope(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, entry.serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, STD_WORKTIME_PGM_SEQ);
    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-std-worktime.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** 코드헬프 SP 실행 (표준 코드헬프 시그니처 — proc-type-work와 동일 파라미터 배선 복제) */
  private async execCodeHelpSp(
    spName: StdWorktimeWhitelistedSp,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertStdWorktimeSpWhitelisted(spName);
    const entry = STD_WORKTIME_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, 1);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, 5000);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), '');
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');
    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-std-worktime.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp SP executed',
    );
    return result;
  }

  async fetchFactUnits(): Promise<FactUnitRow[]> {
    const result = await this.execCodeHelpSp('_SCACodeHelpFactUnit');
    const rows = (result.recordset ?? []) as {
      FactUnit: number;
      FactUnitName: string;
    }[];
    return rows.map((r) => ({
      factUnit: r.FactUnit,
      factUnitName: (r.FactUnitName ?? '').trim(),
    }));
  }

  async fetchRows(query: StdWorktimeQueryDto): Promise<StdWorktimeRow[]> {
    // 브리프 B표: FactUnit 필수, ModelSeq/SerialNo 선택(0/''=전체).
    // WorkingENDDate/SpecSeq/fltProdPlanSeq는 브리프 H.1(b)(c) dead parameter — 전송하지 않는다.
    try {
      const result = await this.execEnvelopeSp(
        'evdm_TPDPOPDBD_StdWorktimeReport',
        {
          FactUnit: query.factUnit,
          ModelSeq: query.modelSeq ?? 0,
          SerialNo: query.serialNo ?? '',
        },
      );
      return ((result.recordset ?? []) as RawStdWorktimeRow[]).map(
        mapStdWorktimeRow,
      );
    } catch (error) {
      // 브리프 F/H.1(a): 필터 결과 0건이면 SP의 동적 피벗 SQL 조립 결함으로
      // SELECT 없는 'ORDER BY'만 남아 SQL Server 오류 156을 던진다(SP 자체 결함, 수정범위 밖).
      // 정상적인 "조회결과 없음"을 500 에러로 사용자에게 노출하지 않도록 여기서 빈 배열로 흡수한다.
      if (isStdWorktimeOrderBySp156Error(error)) {
        this.logger.warn(
          {
            event: 'pop-std-worktime.sp156-absorbed',
            sp: 'evdm_TPDPOPDBD_StdWorktimeReport',
          },
          'SP error 156 absorbed to empty rows (brief §F/§H.1a — dead ORDER BY on 0-row pivot)',
        );
        return [];
      }
      throw error;
    }
  }
}
