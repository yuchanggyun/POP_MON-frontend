import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  FactUnitNameRow,
  ProcErrorFindParams,
  ProcErrorRepository,
} from './proc-error.repository';
import {
  PROC_ERROR_PGM_SEQ,
  RawDeptRow,
  RawErrorRow,
  assertProcErrorSpWhitelisted,
  buildEnvelope,
} from './proc-error.util';

/**
 * RelDeptQuery(ProcStopSeq 단건 시그니처)의 대상 테이블 전량 1쿼리 대체.
 * SELECT-only — evdm_SPDPOPProcErrorRelDeptQuery 소스와 동일 컬럼/명칭해석.
 */
const DEPT_ROWS_SQL = `
SELECT R.ProcStopSeq
     , R.ToDeptSeq
     , ISNULL(D.DeptName, '') AS DeptName
     , R.ProcErrorYN
     , CONVERT(VARCHAR(10), CAST(R.ReceivedDate AS DATE), 120) AS ReceivedDate
     , CONVERT(VARCHAR(10), CAST(R.CompletionDueDate AS DATE), 120) AS CompletionDueDate
     , CONVERT(VARCHAR(10), CAST(R.ClosedDate AS DATE), 120) AS ClosedDate
  FROM EVDM_TPDPOPProcErrorResult AS R WITH (NOLOCK)
  LEFT JOIN _TDADept AS D WITH (NOLOCK)
    ON D.CompanySeq = R.CompanySeq AND D.DeptSeq = R.ToDeptSeq
 WHERE R.CompanySeq = @companySeq`;

const FACT_UNIT_NAMES_SQL = `
SELECT FactUnit, FactUnitName
  FROM _TDAFactUnit WITH (NOLOCK)
 WHERE CompanySeq = @companySeq
 ORDER BY FactUnit`;

@Injectable()
export class ProcErrorProcRepository extends ProcErrorRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ProcErrorProcRepository.name);
  }

  async findErrorRows(params: ProcErrorFindParams): Promise<RawErrorRow[]> {
    const spName = 'evdm_SPDPOPProcErrorListQuery';
    assertProcErrorSpWhitelisted(spName);

    const request = this.mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      buildEnvelope({
        StopType: 0,
        EmpSeq: 0,
        StopDateStr: params.from ?? '',
        StopDateEnd: params.to ?? '',
        FactUnit: 0, // 항상 전체 — 고아(FactUnit NULL) 행 보존 (설계 §1.2)
        ProcSeq: 0,
      }),
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, PROC_ERROR_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    const rows = (result.recordset ?? []) as RawErrorRow[];
    this.logger.debug(
      {
        event: 'pop-proc-error.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: rows.length,
      },
      'SP executed',
    );
    return rows;
  }

  async findDeptRows(): Promise<RawDeptRow[]> {
    const result = await this.mssql
      .request()
      .input('companySeq', sql.Int, 1)
      .query(DEPT_ROWS_SQL);
    return (result.recordset ?? []) as RawDeptRow[];
  }

  async findFactUnitNames(): Promise<FactUnitNameRow[]> {
    const result = await this.mssql
      .request()
      .input('companySeq', sql.Int, 1)
      .query(FACT_UNIT_NAMES_SQL);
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
