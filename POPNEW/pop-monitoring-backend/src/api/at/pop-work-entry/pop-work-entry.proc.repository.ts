import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  POP_WORK_ENTRY_SP_WHITELIST,
  POP_WORK_ENTRY_PGM_SEQ,
  POP_WORK_ENTRY_DEFAULT_FACT_UNIT,
  PopWorkEntryWhitelistedSp,
  assertPopSpWhitelisted,
  buildPopEnvelope,
} from './pop-work-entry.sp.util';
import { PopWorkEntryRepository } from './pop-work-entry.repository';
import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
} from './dto/internal';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
} from './dto/request';

const SP_WHITELIST = POP_WORK_ENTRY_SP_WHITELIST;
const PGM_SEQ = POP_WORK_ENTRY_PGM_SEQ;
const DEFAULT_FACT_UNIT = POP_WORK_ENTRY_DEFAULT_FACT_UNIT;
type WhitelistedSp = PopWorkEntryWhitelistedSp;

@Injectable()
export class PopWorkEntryProcRepository extends PopWorkEntryRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PopWorkEntryProcRepository.name);
  }

  private async execSp(
    spName: WhitelistedSp,
    fields: Record<string, unknown>,
    userSeq = 0,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertPopSpWhitelisted(spName);
    const xml = buildPopEnvelope(fields);
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SP_WHITELIST[spName].serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, userSeq);
    request.input('PgmSeq', sql.Int, PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-work-entry.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  async fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkProcLocAllQuery', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ShopCode: query.shopCode ?? 0,
    });
    return (result.recordset ?? []) as PopWorkEntryZoneRow[];
  }

  async fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<PopWorkEntryWorkerPairRow[]> {
    const userSeq =
      query.userSeq ??
      Number(this.config.get<string>('POP_WORKENTRY_USER_SEQ') ?? 603);
    const result = await this.execSp(
      'evdm_SPDPOPDailyWorkInit',
      { FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT },
      userSeq,
    );
    // set#1 = 작업구역(세션 기반), set#2 = 작업자 2단 배치 — 작업자만 사용
    const sets = result.recordsets as unknown[][];
    return (sets[1] ?? []) as PopWorkEntryWorkerPairRow[];
  }

  async fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkModelSerialQuery', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProcLocSeq: query.procLocSeq,
      ModelSeq: query.modelSeq ?? 0,
      ItemSeq: 0,
      ProdPlanNo: query.prodPlanNo ?? '',
      StartDate: query.startDate,
      EndDate: query.endDate,
    });
    return (result.recordset ?? []) as PopWorkEntryPlanRow[];
  }

  async fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkProcQuery_AT', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProcLocSeq: query.procLocSeq,
      ProdPlanSeq: query.prodPlanSeq,
      ProcSeq: query.procSeq ?? 0,
      ModelSeq: query.modelSeq ?? 0,
      SerialNo: query.serialNo ?? '',
    });
    return (result.recordset ?? []) as PopWorkEntryProcRow[];
  }

  async fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkerQry', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProdPlanSeq: query.prodPlanSeq,
      ProcTypeSeq: query.procTypeSeq,
      ProcSeq: query.procSeq,
    });
    return (result.recordset ?? []) as PopWorkEntryProcWorkerRow[];
  }
}
