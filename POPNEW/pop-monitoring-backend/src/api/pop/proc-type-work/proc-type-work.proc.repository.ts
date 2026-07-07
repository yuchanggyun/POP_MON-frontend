import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  ProcTypeWorkModelsQueryDto,
  ProcTypeWorkSpecsQueryDto,
  ProcTypeWorkSummaryQueryDto,
} from './dto/request';
import {
  FactUnitRow,
  ModelRow,
  ProcTypeWorkRepository,
  SpecRow,
} from './proc-type-work.repository';
import {
  PROC_TYPE_WORK_PGM_SEQ,
  PROC_TYPE_WORK_SP_WHITELIST,
  ProcTypeWorkWhitelistedSp,
  assembleSummary,
  assertProcTypeWorkSpWhitelisted,
  buildEnvelope,
  RawCellRow,
  RawColumnRow,
  RawFixedRow,
  SummaryResult,
} from './proc-type-work.util';

@Injectable()
export class ProcTypeWorkProcRepository extends ProcTypeWorkRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ProcTypeWorkProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체) */
  private async execEnvelopeSp(
    spName: ProcTypeWorkWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertProcTypeWorkSpWhitelisted(spName);
    const entry = PROC_TYPE_WORK_SP_WHITELIST[spName];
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
    request.input('PgmSeq', sql.Int, PROC_TYPE_WORK_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-proc-type-work.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /**
   * 코드헬프 SP 실행 (표준 코드헬프 시그니처).
   * defQueryOption은 SP별로 '키워드 LIKE 절 생략(전량 조회)' 값이 다르다:
   *   FactSpecM은 1(0=MinorName LIKE), ModelSerialNo는 0(1=제품명/2=호기 LIKE).
   * 빈 Keyword로 LIKE 절이 남으면 0건이 되므로 반드시 생략 값을 쓴다.
   */
  private async execCodeHelpSp(
    spName: ProcTypeWorkWhitelistedSp,
    params: { param1?: string; param2?: string },
    defQueryOption = 1,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertProcTypeWorkSpWhitelisted(spName);
    const entry = PROC_TYPE_WORK_SP_WHITELIST[spName];
    if (!('codeHelpSeq' in entry)) {
      throw new Error(`Not a codehelp SP: ${spName}`);
    }
    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'Q');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, entry.codeHelpSeq);
    request.input('DefQueryOption', sql.Int, defQueryOption);
    request.input('CodeHelpType', sql.TinyInt, 1);
    request.input('PageCount', sql.Int, 5000);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), params.param1 ?? '');
    request.input('Param2', sql.NVarChar(50), params.param2 ?? '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-proc-type-work.codehelp',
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

  async fetchSpecs(query: ProcTypeWorkSpecsQueryDto): Promise<SpecRow[]> {
    const result = await this.execCodeHelpSp('EVDM_SCACodeHelpFactSpecM', {
      param1: String(query.factUnit),
    });
    const rows = (result.recordset ?? []) as {
      SpecSeq: number;
      SpecName: string;
    }[];
    return rows.map((r) => ({
      specSeq: r.SpecSeq,
      specName: (r.SpecName ?? '').trim(),
    }));
  }

  async fetchModels(query: ProcTypeWorkModelsQueryDto): Promise<ModelRow[]> {
    const result = await this.execCodeHelpSp(
      'EVDM_SCACodeHelpFactModelSerialNo',
      {
        param1: String(query.factUnit),
        param2: String(query.specSeq),
      },
      0, // 이 SP는 0이 전량 조회 (1=제품명 LIKE, 2=호기 LIKE)
    );
    const rows = (result.recordset ?? []) as {
      ModelSeq: number;
      ModelName: string;
    }[];
    // 코드헬프는 기종×호기 행 — 기종 선택용으로 ModelSeq 기준 dedupe
    const byModelSeq = new Map<number, ModelRow>();
    for (const r of rows) {
      if (!byModelSeq.has(r.ModelSeq)) {
        byModelSeq.set(r.ModelSeq, {
          modelSeq: r.ModelSeq,
          modelName: (r.ModelName ?? '').trim(),
        });
      }
    }
    return [...byModelSeq.values()].sort((a, b) =>
      a.modelName.localeCompare(b.modelName, 'ko'),
    );
  }

  async fetchSummary(
    query: ProcTypeWorkSummaryQueryDto,
  ): Promise<SummaryResult> {
    const result = await this.execEnvelopeSp(
      'evdm_TPDPOPDailyWorkMonthlyProcTypeQuery',
      {
        FactUnit: query.factUnit ?? 0,
        ModelSeq: query.modelSeq ?? 0,
        SerialNo: query.serialNo ?? '',
        SpecSeq: query.specSeq ?? 0,
        WorkingENDDate: query.yearMonth ?? '',
      },
    );
    const [columnRows, fixedRows, cellRows] = result.recordsets as unknown as [
      RawColumnRow[] | undefined,
      RawFixedRow[] | undefined,
      RawCellRow[] | undefined,
    ];
    return assembleSummary(columnRows ?? [], fixedRows ?? [], cellRows ?? []);
  }
}
