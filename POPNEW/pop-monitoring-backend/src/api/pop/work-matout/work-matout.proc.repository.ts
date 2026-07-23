import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { WorkMatoutQueryDto } from './dto/request';
import { FactUnitRow, WorkMatoutRepository } from './work-matout.repository';
import {
  WORK_MATOUT_PGM_SEQ,
  WORK_MATOUT_SP_WHITELIST,
  WorkMatoutWhitelistedSp,
  assertWorkMatoutSpWhitelisted,
  buildEnvelope,
  currentYearMonth,
  mapWorkMatoutRow,
  RawWorkMatoutRow,
  WorkMatoutRow,
} from './work-matout.util';

@Injectable()
export class WorkMatoutProcRepository extends WorkMatoutRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(WorkMatoutProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체) */
  private async execEnvelopeSp(
    spName: WorkMatoutWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertWorkMatoutSpWhitelisted(spName);
    const entry = WORK_MATOUT_SP_WHITELIST[spName];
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
    request.input('PgmSeq', sql.Int, WORK_MATOUT_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-work-matout.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** 코드헬프 SP 실행 (표준 코드헬프 시그니처 — proc-type-work 모듈 로직 복제) */
  private async execCodeHelpSp(
    spName: WorkMatoutWhitelistedSp,
    params: { param1?: string; param2?: string },
    defQueryOption = 1,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertWorkMatoutSpWhitelisted(spName);
    const entry = WORK_MATOUT_SP_WHITELIST[spName];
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
        event: 'pop-work-matout.codehelp',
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

  async fetchRows(query: WorkMatoutQueryDto): Promise<WorkMatoutRow[]> {
    // 브리프 B표 필드명 그대로 봉투에 매핑. WorkingDate 생략 시 당월(YYYYMM)로 보정
    // (SP가 6자리 비교라 빈값이면 자재출고 분기 사실상 0건 — 브리프 B표/H.5).
    const result = await this.execEnvelopeSp(
      'evdm_TPDPOPDailyWorkMatOutQuery',
      {
        FactUnit: query.factUnit ?? 0,
        WorkingDate: query.workingDate ?? currentYearMonth(),
        WorkOrderNo: query.workOrderNo ?? '',
        ProdPlanNo: query.prodPlanNo ?? '',
      },
    );
    const raw = (result.recordset ?? []) as RawWorkMatoutRow[];
    return raw.map(mapWorkMatoutRow);
  }
}
