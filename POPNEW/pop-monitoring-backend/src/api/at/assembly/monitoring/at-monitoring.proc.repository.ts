import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringRepository } from './at-monitoring.repository';
import {
  AtGridRowDbDto,
  AtLocationDbDto,
  AtPlanActivityDbDto,
  AtPlanRowDbDto,
  AtProcRowDbDto,
  AtWorkTimeDbDto,
} from './dto/internal/at-monitoring.db.dto';

const SP_TODAY_GRID = 'evdm_TPDPOPDailyWorkProcDailyWorkingQueryAt';
const SP_LIVE_STATUS = 'evdm_TPDPOPLiveWorkStatusQueryAT';
const SP_LOCATIONS = 'EVDM_SPDCodeHelpPOPWorkLocation';
const SP_PLANS = 'evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery';
const SP_PROC_ROWS = 'evdm_SPDPOPDailyWorkProcQuery_AT';
const SP_WORK_TIMES = 'evdm_SPDPOPDailyWorkerHistoryQueryBoard';

/** 표준 8파라미터 XML DataBlock1 빌더 (숫자/승인된 리터럴만 삽입) */
const buildXml = (fields: Record<string, number | string>): string =>
  `<ROOT><DataBlock1>` +
  `<WorkingTag>A</WorkingTag>` +
  `<IDX_NO>1</IDX_NO>` +
  `<Status>0</Status>` +
  `<DataSeq>1</DataSeq>` +
  `<Selected>1</Selected>` +
  `<TABLE_NAME>DataBlock1</TABLE_NAME>` +
  `<IsChangedMst>0</IsChangedMst>` +
  Object.entries(fields)
    .map(([key, value]) => `<${key}>${value}</${key}>`)
    .join('') +
  `</DataBlock1></ROOT>`;

const assertSafeInt = (name: string, value: number): number => {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return value;
};

const assertYmd = (name: string, value: string): string => {
  if (!/^\d{8}$/.test(value)) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return value;
};

@Injectable()
export class AtMonitoringProcRepository extends AtMonitoringRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(AtMonitoringProcRepository.name);
  }

  /**
   * 표준 8파라미터 조회 SP 실행 (구버전 /api/TodatAT 시그니처 그대로)
   */
  private async executeStandardQuery<T>(
    sp: string,
    fields: Record<string, number | string>,
    operation: string,
  ): Promise<T[]> {
    this.logger.debug(
      { event: 'db.sp.call', operation, sp, fields },
      'call sp',
    );

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildXml(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(50), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 0);

    const result = await request.execute(sp);
    const rows = (result.recordsets?.[0] ?? result.recordset ?? []) as T[];

    this.logger.debug(
      { event: 'db.sp.result', operation, sp, rowCount: rows.length },
      'sp result',
    );

    return rows;
  }

  async findTodayGrid(factUnit: number): Promise<AtGridRowDbDto[]> {
    return this.executeStandardQuery<AtGridRowDbDto>(
      SP_TODAY_GRID,
      { FactUnit: assertSafeInt('factUnit', factUnit) },
      'at_today_grid',
    );
  }

  async findLiveStatus(factUnit: number): Promise<AtGridRowDbDto[]> {
    return this.executeStandardQuery<AtGridRowDbDto>(
      SP_LIVE_STATUS,
      { FactUnit: assertSafeInt('factUnit', factUnit) },
      'at_live_status',
    );
  }

  /**
   * 작업로케이션 코드헬프 (읽기 전용 — 동적 SELECT만 수행하는 SP, 정의 확인됨).
   * Param1=FactUnit 필터. PageCount는 SET ROWCOUNT로 동작.
   */
  async findLocations(factUnit: number): Promise<AtLocationDbDto[]> {
    assertSafeInt('factUnit', factUnit);

    this.logger.debug(
      { event: 'db.sp.call', operation: 'at_locations', sp: SP_LOCATIONS },
      'call sp',
    );

    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'A');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, 0);
    request.input('DefQueryOption', sql.Int, 1);
    request.input('CodeHelpType', sql.TinyInt, 0);
    request.input('PageCount', sql.Int, 100);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), String(factUnit));
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const result = await request.execute(SP_LOCATIONS);
    const rows = (result.recordset ?? []) as AtLocationDbDto[];

    this.logger.debug(
      {
        event: 'db.sp.result',
        operation: 'at_locations',
        rowCount: rows.length,
      },
      'sp result',
    );

    return rows;
  }

  async findPlans(
    factUnit: number,
    procLocSeq: number,
    startDate: string,
    endDate: string,
  ): Promise<AtPlanRowDbDto[]> {
    return this.executeStandardQuery<AtPlanRowDbDto>(
      SP_PLANS,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        ProcLocSeq: assertSafeInt('procLocSeq', procLocSeq),
        ModelSeq: 0,
        ItemSeq: 0,
        ProdPlanNo: '',
        StartDate: assertYmd('startDate', startDate),
        EndDate: assertYmd('endDate', endDate),
      },
      'at_plans',
    );
  }

  async findProcRows(
    factUnit: number,
    procLocSeq: number,
    prodPlanSeq: number,
  ): Promise<AtProcRowDbDto[]> {
    return this.executeStandardQuery<AtProcRowDbDto>(
      SP_PROC_ROWS,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        ProcLocSeq: assertSafeInt('procLocSeq', procLocSeq),
        ProdPlanSeq: assertSafeInt('prodPlanSeq', prodPlanSeq),
        ProcSeq: 0,
        ModelSeq: 0,
        SerialNo: '',
      },
      'at_proc_rows',
    );
  }

  /**
   * 지정일 작업자 세션 시각 (읽기 전용 조회 SP — 정의 확인됨 2026-07-06).
   * 이 SP는 A.FactUnit 등치 필터라 FactUnit=0 전체조회가 불가하며,
   * QueryDateFr=QueryDateTo=대상일로 해당 일자 세션만 조회한다.
   */
  async findWorkTimes(
    factUnit: number,
    dateYmd: string,
  ): Promise<AtWorkTimeDbDto[]> {
    return this.executeStandardQuery<AtWorkTimeDbDto>(
      SP_WORK_TIMES,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        QueryDateFr: assertYmd('dateYmd', dateYmd),
        QueryDateTo: assertYmd('dateYmd', dateYmd),
      },
      'at_work_times',
    );
  }

  /**
   * 플랜별 마지막 POP 작업활동일 — EVDM_TPDPOPDailyWork 직접 집계
   * (읽기 전용 SELECT, 파라미터화). 작업 시작/종료일 중 큰 값의 플랜별
   * 최댓값을 yyyymmdd로 반환한다. 이월 fossil 판정(60일 무활동 컷) 원천.
   */
  async findLastActivityByPlan(
    factUnit: number,
  ): Promise<AtPlanActivityDbDto[]> {
    assertSafeInt('factUnit', factUnit);

    this.logger.debug(
      { event: 'db.query.call', operation: 'at_last_activity' },
      'query last activity',
    );

    const request = this.mssql.request();
    request.input('FactUnit', sql.Int, factUnit);
    const result = await request.query(
      `SELECT ProdPlanSeq,
              MAX(CASE WHEN ISNULL(WorkingENDDate, '') > ISNULL(WorkingSTDate, '')
                       THEN WorkingENDDate ELSE WorkingSTDate END) AS LastActivityDate
         FROM EVDM_TPDPOPDailyWork
        WHERE CompanySeq = 1 AND FactUnit = @FactUnit
        GROUP BY ProdPlanSeq`,
    );
    const rows = (result.recordset ?? []) as AtPlanActivityDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'at_last_activity',
        rowCount: rows.length,
      },
      'query result',
    );

    return rows;
  }
}
