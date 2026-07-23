import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  DailyWorkListTab1QueryDto,
  DailyWorkListTab2QueryDto,
} from './dto/request';
import { DailyWorkListRepository, FactUnitRow } from './daily-work-list.repository';
import {
  assembleDailyWorkListPivot,
  assertDailyWorkListSpWhitelisted,
  buildEnvelope,
  DAILY_WORK_LIST_PGM_SEQ,
  DAILY_WORK_LIST_SP_WHITELIST,
  DailyWorkListWhitelistedSp,
  PivotResult,
  RawCellRow,
  RawColumnRow,
  RawFixedRow,
} from './daily-work-list.util';

@Injectable()
export class DailyWorkListProcRepository extends DailyWorkListRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(DailyWorkListProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체 — Tab1/Tab2) */
  private async execEnvelopeSp(
    spName: DailyWorkListWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertDailyWorkListSpWhitelisted(spName);
    const entry = DAILY_WORK_LIST_SP_WHITELIST[spName];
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
    request.input('PgmSeq', sql.Int, DAILY_WORK_LIST_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-daily-work-list.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** 코드헬프 SP 실행 (생산사업장 콤보 — proc-type-work 모듈과 동일 표준 시그니처) */
  private async execCodeHelpSp(
    spName: DailyWorkListWhitelistedSp,
    params: { param1?: string },
  ): Promise<sql.IProcedureResult<unknown>> {
    assertDailyWorkListSpWhitelisted(spName);
    const entry = DAILY_WORK_LIST_SP_WHITELIST[spName];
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
    request.input('Param1', sql.NVarChar(50), params.param1 ?? '');
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-daily-work-list.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp SP executed',
    );
    return result;
  }

  async fetchFactUnits(): Promise<FactUnitRow[]> {
    const result = await this.execCodeHelpSp('_SCACodeHelpFactUnit', {});
    const rows = (result.recordset ?? []) as {
      FactUnit: number;
      FactUnitName: string;
    }[];
    return rows.map((r) => ({
      factUnit: r.FactUnit,
      factUnitName: (r.FactUnitName ?? '').trim(),
    }));
  }

  async fetchTab1(query: DailyWorkListTab1QueryDto): Promise<PivotResult> {
    const result = await this.execEnvelopeSp('evdm_TPDPOPDailyWorkQuery', {
      FactUnit: query.factUnit,
      SpecSeq: query.specSeq ?? 0,
      ModelSeq: query.modelSeq ?? 0,
      SerialNo: query.serialNo ?? '',
    });
    return this.assembleFromResult(result);
  }

  async fetchTab2(query: DailyWorkListTab2QueryDto): Promise<PivotResult> {
    const result = await this.execEnvelopeSp(
      'evdm_TPDPOPDailyWorkProdPlanQuery',
      {
        FactUnit: query.factUnit,
        SpecSeq: query.specSeq ?? 0,
        ModelSeq: query.modelSeq ?? 0,
        SerialNo: query.serialNo ?? '',
      },
    );
    return this.assembleFromResult(result);
  }

  private assembleFromResult(
    result: sql.IProcedureResult<unknown>,
  ): PivotResult {
    const [columnRows, fixedRows, cellRows] = result.recordsets as unknown as [
      RawColumnRow[] | undefined,
      RawFixedRow[] | undefined,
      RawCellRow[] | undefined,
    ];
    return assembleDailyWorkListPivot(
      columnRows ?? [],
      fixedRows ?? [],
      cellRows ?? [],
    );
  }
}
