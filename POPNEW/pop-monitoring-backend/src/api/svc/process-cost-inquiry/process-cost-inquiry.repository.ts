import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  PROCESS_COST_INQUIRY_PGM_SEQ,
  PROCESS_COST_INQUIRY_SERVICE_SEQ,
  PROCESS_COST_INQUIRY_SP,
  ProcessCostInquiryFilter,
  buildProcessCostInquiryXml,
} from './process-cost-inquiry.util';

/** evdm_SSIASCustProcCostQuery 목록 분기(ProcSeq=0, InOutFlag=0) 산출 행 — 사용 컬럼만 타이핑, 나머지는 통과. */
export interface RawProcessCostRow {
  ProcSeq: number;
  ProcNo: string | null;
  ProcDate: string | null;
  RecvNo: string | null;
  BizUnit: number | null;
  BizUnitName: string | null;
  CustSeq: number | null;
  CustName: string | null;
  ItemSeq: number | null;
  ItemName: string | null;
  ItemNo: string | null;
  UnitSeq: number | null;
  UnitName: string | null;
  Qty: number | null;
  Price: number | null;
  CurAmt: number | null;
  CurVat: number | null;
  TotalAmt: number | null;
  DomAmt: number | null;
  DomVAT: number | null;
  DomTotalAmt: number | null;
  UMCostType: number | null;
  UMCostTypeName: string | null;
  SMChargeType: number | null;
  SMChargeTypeName: string | null;
  OutType: number | null;
  OutTypeName: string | null;
  IsInclusedVAT: string | null;
  EmpSeq: number | null;
  EmpName: string | null;
  DeptSeq: number | null;
  DeptName: string | null;
  SerialNo: string | null;
  LotNo: string | null;
  SuffName: string | null;
  ASState: number | null;
  ProgressNo: number | null;
  ProgressStatus: string | null;
  CfmStatus: string | null;
  [key: string]: unknown;
}

@Injectable()
export class SvcProcessCostInquiryRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(SvcProcessCostInquiryRepository.name);
  }

  /**
   * evdm_SSIASCustProcCostQuery EXEC — 부작용 없음(순수 SELECT + #임시테이블),
   * B-1(EXEC) 경로 채택 근거는 svc-2x-process-cost-inquiry-report.md 참조.
   */
  async query(filter: ProcessCostInquiryFilter): Promise<RawProcessCostRow[]> {
    const request = this.mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      buildProcessCostInquiryXml(filter),
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, PROCESS_COST_INQUIRY_SERVICE_SEQ);
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, PROCESS_COST_INQUIRY_PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(PROCESS_COST_INQUIRY_SP);
    const rows = (result.recordset ?? []) as RawProcessCostRow[];
    this.logger.debug(
      {
        event: 'svc-process-cost-inquiry.sp',
        sp: PROCESS_COST_INQUIRY_SP,
        elapsedMs: Date.now() - startedAt,
        rows: rows.length,
      },
      'SP executed',
    );
    return rows;
  }
}
