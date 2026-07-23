import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 원화면 FrmSIASCustRepairResult_evdm (PgmSeq 2003316, 서비스정비처리결과).
 * 조회 SP evdm_SSIASCustWorkOrderResultQuery — .206 sys.sql_modules 실측(2026-07-24):
 * 순수 SELECT(실테이블 INSERT/UPDATE/DELETE 없음) → EXEC 직결(B-1) 경로.
 * 입력필터는 DataBlock1/RecvSeq(int) 단일 — @xmlFlags=2(element-centric, SP 원본 호출 예시와 동일).
 */
const PGM_SEQ = 2003316;
const SERVICE_SEQ = 2002786; // discovery: Svc=2002786/Meth=1 "조회"
const SP_NAME = 'evdm_SSIASCustWorkOrderResultQuery';

/**
 * SP 최종 SELECT 원본 컬럼(30열).
 * IsFinish/*Date 계열은 원천 테이블 EVDM_TSIASCustWorkOrderResult 에서 nchar 고정길이
 * (sys.columns 실측: IsFinish nchar(2), *Date 계열 nchar(16)) — trim 필요.
 */
interface RawRow {
  WorkProgressSeq: number;
  WorkOrderSeq: number;
  RecvSeq: number;
  WorkOrderDate: string;
  EmpSeq: number;
  EmpName: string;
  ItemSeq: number;
  ItemNo: string;
  ItemName: string;
  LaborCost: number;
  IsFinish: string;
  FinishDate: string;
  ChargeType: number;
  CustSeq: number;
  CustName: string;
  WorkOrder: string;
  Remark: string;
  WorkFrDate: string;
  WorkToDate: string;
  CostType: number;
  CCtrSeq: number;
  CCtrName: string;
  CostTypeName: string;
  CustNameTxt: string;
  Confirm: string;
  WorkProgress: string;
  WorkResult: string;
  WorkDueDate: string;
  RecvNo: string;
  PartAmt: number;
}

export interface RepairResultRow {
  workProgressSeq: number;
  workOrderSeq: number;
  recvSeq: number;
  recvNo: string;
  workOrderDate: string;
  empSeq: number;
  empName: string;
  itemSeq: number;
  itemNo: string;
  itemName: string;
  laborCost: number;
  isFinish: string;
  finishDate: string;
  chargeType: number;
  custSeq: number;
  custName: string;
  custNameTxt: string;
  workOrder: string;
  remark: string;
  workFrDate: string;
  workToDate: string;
  costType: number;
  costTypeName: string;
  cCtrSeq: number;
  cCtrName: string;
  confirm: string;
  workProgress: string;
  workResult: string;
  workDueDate: string;
  partAmt: number;
}

function mapRow(r: RawRow): RepairResultRow {
  return {
    workProgressSeq: r.WorkProgressSeq,
    workOrderSeq: r.WorkOrderSeq,
    recvSeq: r.RecvSeq,
    recvNo: r.RecvNo,
    workOrderDate: (r.WorkOrderDate ?? '').trim(),
    empSeq: r.EmpSeq,
    empName: r.EmpName,
    itemSeq: r.ItemSeq,
    itemNo: r.ItemNo,
    itemName: r.ItemName,
    laborCost: r.LaborCost,
    isFinish: (r.IsFinish ?? '').trim(),
    finishDate: (r.FinishDate ?? '').trim(),
    chargeType: r.ChargeType,
    custSeq: r.CustSeq,
    custName: r.CustName,
    custNameTxt: r.CustNameTxt,
    workOrder: r.WorkOrder,
    remark: r.Remark,
    workFrDate: (r.WorkFrDate ?? '').trim(),
    workToDate: (r.WorkToDate ?? '').trim(),
    costType: r.CostType,
    costTypeName: r.CostTypeName,
    cCtrSeq: r.CCtrSeq,
    cCtrName: r.CCtrName,
    confirm: r.Confirm,
    workProgress: r.WorkProgress,
    workResult: r.WorkResult,
    workDueDate: (r.WorkDueDate ?? '').trim(),
    partAmt: r.PartAmt,
  };
}

@Injectable()
export class SvcRepairResultRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 서비스정비처리결과 조회 (RecvSeq 단일 필터). */
  async query(params: { recvSeq: number; userSeq?: number }): Promise<RepairResultRow[]> {
    const xml =
      `<ROOT><DataBlock1>` +
      `<RecvSeq>${escapeXml(params.recvSeq)}</RecvSeq>` +
      `</DataBlock1></ROOT>`;

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SERVICE_SEQ);
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, params.userSeq ?? 0);
    request.input('PgmSeq', sql.Int, PGM_SEQ);

    const result = await request.execute(SP_NAME);
    const rows = (result.recordset ?? []) as RawRow[];
    return rows.map(mapRow);
  }
}
