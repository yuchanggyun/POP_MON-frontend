import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';
import { RepairResultInquiryQueryDto } from './dto/request';

/**
 * 원화면 FrmSIASCustWorkOrderResultList_evdm (PgmSeq 2003326, 서비스정비처리결과조회).
 * 조회 SP evdm_SSIASCustWorkOrderResultListQuery — .206 sys.sql_modules 실측(2026-07-24) 결과
 * 실테이블 INSERT/UPDATE/DELETE 없음(순수 SELECT) → EXEC 직결(B-1) 경로.
 */
const PGM_SEQ = 2003326;
const SERVICE_SEQ = 2002786;
const SP_NAME = 'evdm_SSIASCustWorkOrderResultListQuery';

/**
 * SP 최종 SELECT 원본 컬럼 (ISNULL로 전부 NOT NULL 보장됨).
 * ⚠ .206 sys.columns 실측(2026-07-24): WorkOrderDate/FinishDate/WorkFrDate/WorkToDate/WorkDueDate는
 * 원천 테이블에서 nchar(8) 고정폭(빈 값이면 공백 패딩), IsFinish도 nchar(1)(정수 아닌 문자 '0'/'1') —
 * 아래 mapRow에서 trim 처리.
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

export interface RepairResultInquiryRow {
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
  /** '1'=완료, 그 외='0' 등 (원천 nchar(1)) */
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

function mapRow(r: RawRow): RepairResultInquiryRow {
  return {
    workProgressSeq: r.WorkProgressSeq,
    workOrderSeq: r.WorkOrderSeq,
    recvSeq: r.RecvSeq,
    recvNo: r.RecvNo,
    workOrderDate: r.WorkOrderDate.trim(),
    empSeq: r.EmpSeq,
    empName: r.EmpName,
    itemSeq: r.ItemSeq,
    itemNo: r.ItemNo,
    itemName: r.ItemName,
    laborCost: r.LaborCost,
    isFinish: r.IsFinish.trim(),
    finishDate: r.FinishDate.trim(),
    chargeType: r.ChargeType,
    custSeq: r.CustSeq,
    custName: r.CustName,
    custNameTxt: r.CustNameTxt,
    workOrder: r.WorkOrder,
    remark: r.Remark,
    workFrDate: r.WorkFrDate.trim(),
    workToDate: r.WorkToDate.trim(),
    costType: r.CostType,
    costTypeName: r.CostTypeName,
    cCtrSeq: r.CCtrSeq,
    cCtrName: r.CCtrName,
    confirm: r.Confirm,
    workProgress: r.WorkProgress,
    workResult: r.WorkResult,
    workDueDate: r.WorkDueDate.trim(),
    partAmt: r.PartAmt,
  };
}

@Injectable()
export class SvcRepairResultInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(params: RepairResultInquiryQueryDto): Promise<RepairResultInquiryRow[]> {
    const xml =
      `<ROOT><DataBlock1>` +
      `<FrDate>${escapeXml(params.finishDateFrom ?? '')}</FrDate>` +
      `<ToDate>${escapeXml(params.finishDateTo ?? '')}</ToDate>` +
      `<CustSeq>${escapeXml(params.custSeq ?? 0)}</CustSeq>` +
      `<RecvNo>${escapeXml(params.recvNo ?? '')}</RecvNo>` +
      `<BizUnit>${escapeXml(params.bizUnit ?? 0)}</BizUnit>` +
      `<WorkOrderDateFr>${escapeXml(params.workOrderDateFrom ?? '')}</WorkOrderDateFr>` +
      `<WorkOrderDateTo>${escapeXml(params.workOrderDateTo ?? '')}</WorkOrderDateTo>` +
      `</DataBlock1></ROOT>`;

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SERVICE_SEQ);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, PGM_SEQ);

    const result = await request.execute(SP_NAME);
    const rows = (result.recordset ?? []) as RawRow[];
    return rows.map(mapRow);
  }
}
