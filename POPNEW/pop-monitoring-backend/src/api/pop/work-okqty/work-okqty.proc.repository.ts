import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { WorkOkqtyQueryDto } from './dto/request';
import {
  WorkOkqtyFactUnitRow,
  WorkOkqtyRepository,
  WorkOkqtyRow,
} from './work-okqty.repository';
import {
  WORK_OKQTY_PGM_SEQ,
  WORK_OKQTY_SP_WHITELIST,
  WorkOkqtyWhitelistedSp,
  assertWorkOkqtySpWhitelisted,
  buildEnvelope,
  mapWorkOkqtyRow,
  RawWorkOkqtyRow,
} from './work-okqty.util';

@Injectable()
export class WorkOkqtyProcRepository extends WorkOkqtyRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(WorkOkqtyProcRepository.name);
  }

  /** 표준 봉투 SP 실행 (조회 본체) */
  private async execEnvelopeSp(
    spName: WorkOkqtyWhitelistedSp,
    fields: Record<string, unknown>,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertWorkOkqtySpWhitelisted(spName);
    const entry = WORK_OKQTY_SP_WHITELIST[spName];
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
    request.input('PgmSeq', sql.Int, WORK_OKQTY_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-work-okqty.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** 코드헬프 SP 실행 (표준 코드헬프 시그니처, proc-type-work 로직 복제 — READ 참조) */
  private async execCodeHelpSp(
    spName: WorkOkqtyWhitelistedSp,
    params: { param1?: string; param2?: string },
    defQueryOption = 1,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertWorkOkqtySpWhitelisted(spName);
    const entry = WORK_OKQTY_SP_WHITELIST[spName];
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
        event: 'pop-work-okqty.codehelp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: result.recordset?.length ?? 0,
      },
      'CodeHelp SP executed',
    );
    return result;
  }

  async fetchRows(query: WorkOkqtyQueryDto): Promise<WorkOkqtyRow[]> {
    // 브리프 B표 매핑: FactUnit(ISNULL→0)/WorkingDate(ISNULL→'')/WorkOrderNo(ISNULL→'')/
    // ProdPlanNo(ISNULL→'') — 전부 미지정 시 SP의 ISNULL 기본값과 동일하게 채운다.
    const result = await this.execEnvelopeSp('evdm_TPDPOPDailyWorkOKQtyQuery', {
      FactUnit: query.factUnit ?? 0,
      WorkingDate: query.workingDate ?? '',
      WorkOrderNo: query.workOrderNo ?? '',
      ProdPlanNo: query.prodPlanNo ?? '',
    });
    const rows = (result.recordset ?? []) as RawWorkOkqtyRow[];
    return rows.map(mapWorkOkqtyRow);
  }

  async fetchFactUnits(): Promise<WorkOkqtyFactUnitRow[]> {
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
}
