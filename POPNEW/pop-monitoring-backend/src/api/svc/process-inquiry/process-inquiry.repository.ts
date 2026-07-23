import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface ProcessInquiryQuery {
  companySeq?: number;
  procSeq?: number;
  procDateFrom?: string; // YYYYMMDD
  procDateTo?: string; // YYYYMMDD
  recvNo?: string;
  procNo?: string;
  serialNo?: string;
  itemNo?: string;
  itemName?: string;
  lotNo?: string;
  custSeq?: number;
  procState?: number;
  procDeptSeq?: number;
  procEmpSeq?: number;
  pjtSeq?: number;
  bizUnit?: number;
  smExpKind?: number;
  umGuarantType?: number;
  asProcCd?: number;
  umCostType?: number;
}

export interface ProcessInquiryRow {
  procSeq: number;
  procNo: string | null;
  custSeq: number;
  custName: string | null;
  recvSeq: number | null;
  recvNo: string | null;
  recvName: string | null;
  procState: number | null;
  procStateName: string | null;
  procDate: string | null;
  procDeptSeq: number | null;
  procDeptName: string | null;
  procEmpSeq: number | null;
  procEmpName: string | null;
  pjtSeq: number | null;
  pjtName: string | null;
  itemSeq: number | null;
  itemName: string | null;
  itemNo: string | null;
  spec: string | null;
  serialNo: string | null;
  lotNo: string | null;
  asHClass: number | null;
  asHClassName: string | null;
  asMClass: number | null;
  asMClassName: string | null;
  asLClass: number | null;
  asLClassName: string | null;
  errHClass: number | null;
  errHClassName: string | null;
  errMClass: number | null;
  errMClassName: string | null;
  errLClass: number | null;
  errLClassName: string | null;
  remark: string | null;
  asState: number | null;
  asCause: string | null;
  asMeasure: string | null;
  asWorkList: string | null;
  recvDate: string | null;
  recvTime: string | null;
  reqDate: string | null;
  reqTime: string | null;
  reqName: string | null;
  reqCall: string | null;
  recvDeptName: string | null;
  recvEmpName: string | null;
  bizUnit: number | null;
  bizUnitName: string | null;
  procPhoto: string | null;
  fileSeq: number | null;
  repairTime: number | null;
  toolSeq: number | null;
  toolNo: string | null;
  toolName: string | null;
  umGuarantTypeName: string | null;
  smExpKindName: string | null;
  umCostType: number | null;
  umCostTypeName: string | null;
  asProcCd: number | null;
  asProcName: string | null;
}

@Injectable()
export class SvcProcessInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 포트-SELECT(B-2 경로).
   * 원 SP `EVDM_SSIASCustProcQuery2`는 최종 SELECT 직전에
   * 실테이블 UPDATE 부작용이 있다:
   *   UPDATE EVDM_TSIASCustProc SET IsProg = b.IsProg FROM ... LEFT JOIN _TCOMGroupWare ...
   * (# 임시테이블이 아닌 실테이블 쓰기 — 조회 화면에서 EXEC 직결 금지 대상)
   * 따라서 이 SP를 그대로 EXEC하지 않고, 최종 SELECT 로직만 파라미터화 쿼리로 이식한다.
   * 진행추적(#Tmp_FromTable/기타출고)·승인상태(GroupWare)·결재(Confirm)·보증기간 파생 컬럼(AssureDateFr/To,
   * DurationDay, PartsMailDay)·수입관련(InvoiceNoCom, PartsShipDate, DVReqNo 등)은 부분 이식에서 생략했다
   * (report 참조 — 필요 시 후속 확장).
   */
  async query(q: ProcessInquiryQuery): Promise<ProcessInquiryRow[]> {
    const companySeq = q.companySeq ?? 1;
    const procSeq = q.procSeq ?? 0;
    const procDateFrom = q.procDateFrom || '19990101';
    const procDateTo = q.procDateTo || '99991231';

    const result = await this.mssql
      .request()
      .input('companySeq', sql.Int, companySeq)
      .input('procSeq', sql.Int, procSeq)
      .input('custSeq', sql.Int, q.custSeq ?? 0)
      .input('procState', sql.Int, q.procState ?? 0)
      .input('procDeptSeq', sql.Int, q.procDeptSeq ?? 0)
      .input('procEmpSeq', sql.Int, q.procEmpSeq ?? 0)
      .input('pjtSeq', sql.Int, q.pjtSeq ?? 0)
      .input('recvNo', sql.NVarChar(100), q.recvNo ?? '')
      .input('procNo', sql.NVarChar(20), q.procNo ?? '')
      .input('serialNo', sql.NVarChar(20), q.serialNo ?? '')
      .input('procDateFrom', sql.NChar(8), procDateFrom)
      .input('procDateTo', sql.NChar(8), procDateTo)
      .input('itemName', sql.NVarChar(100), q.itemName ?? '')
      .input('itemNo', sql.NVarChar(100), q.itemNo ?? '')
      .input('bizUnit', sql.Int, q.bizUnit ?? 0)
      .input('lotNo', sql.NVarChar(30), q.lotNo ?? '')
      .input('smExpKind', sql.Int, q.smExpKind ?? 0)
      .input('umGuarantType', sql.Int, q.umGuarantType ?? 0)
      .input('asProcCd', sql.Int, q.asProcCd ?? 0)
      .input('umCostType', sql.Int, q.umCostType ?? 0).query(`
        SELECT
          A.ProcSeq AS procSeq, A.ProcNo AS procNo, A.CustSeq AS custSeq,
          ISNULL((SELECT CustName FROM _TDACust WHERE CompanySeq = @companySeq AND CustSeq = A.CustSeq), '') AS custName,
          C.RecvSeq AS recvSeq, C.RecvNo AS recvNo, C.RecvName AS recvName,
          A.ProcState AS procState,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ProcState), '') AS procStateName,
          A.ProcDate AS procDate,
          A.ProcDeptSeq AS procDeptSeq,
          ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @companySeq AND DeptSeq = A.ProcDeptSeq), '') AS procDeptName,
          A.ProcEmpSeq AS procEmpSeq,
          ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @companySeq AND EmpSeq = A.ProcEmpSeq), '') AS procEmpName,
          A.PJTSeq AS pjtSeq,
          ISNULL((SELECT PJTName FROM _TPJTProject WHERE CompanySeq = @companySeq AND PJTSeq = C.PJTSeq), '') AS pjtName,
          A.ItemSeq AS itemSeq,
          ISNULL(B.ItemName, '') AS itemName, ISNULL(B.ItemNo, '') AS itemNo, ISNULL(B.Spec, '') AS spec,
          A.SerialNo AS serialNo, A.LotNo AS lotNo,
          A.ASHClass AS asHClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ASHClass), '') AS asHClassName,
          A.ASMClass AS asMClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ASMClass), '') AS asMClassName,
          A.ASLClass AS asLClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ASLClass), '') AS asLClassName,
          A.ErrHClass AS errHClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ErrHClass), '') AS errHClassName,
          A.ErrMClass AS errMClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ErrMClass), '') AS errMClassName,
          A.ErrLClass AS errLClass,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = A.ErrLClass), '') AS errLClassName,
          A.Remark AS remark, A.ASState AS asState, A.ASCause AS asCause, A.ASMeasure AS asMeasure, A.ASWorkList AS asWorkList,
          ISNULL(C.RecvDate, '') AS recvDate, ISNULL(C.RecvTime, '') AS recvTime,
          ISNULL(C.ReqDate, '') AS reqDate, ISNULL(C.ReqTime, '') AS reqTime,
          ISNULL(C.ReqName, '') AS reqName, ISNULL(C.ReqCall, '') AS reqCall,
          ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @companySeq AND DeptSeq = C.RecvDeptSeq), '') AS recvDeptName,
          ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @companySeq AND EmpSeq = C.RecvEmpSeq), '') AS recvEmpName,
          C.BizUnit AS bizUnit,
          ISNULL((SELECT BizUnitName FROM _TDABizUnit WHERE CompanySeq = @companySeq AND BizUnit = C.BizUnit), '') AS bizUnitName,
          ISNULL(E.ProcPhoto, '') AS procPhoto, ISNULL(E.FileSeq, 0) AS fileSeq, ISNULL(E.RepairTime, 0) AS repairTime,
          ISNULL(C.ToolSeq, 0) AS toolSeq, ISNULL(T.ToolNo, '') AS toolNo, ISNULL(T.ToolName, '') AS toolName,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = X.UMGuarantType), '') AS umGuarantTypeName,
          ISNULL((SELECT MinorName FROM _TDASMinor WHERE CompanySeq = @companySeq AND MinorSeq = C.SMExpKind), '') AS smExpKindName,
          J.CostType AS umCostType,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = J.CostType), '') AS umCostTypeName,
          X.ASProcCd AS asProcCd,
          ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @companySeq AND MinorSeq = X.ASProcCd), '') AS asProcName
        FROM _TSIASCustProc AS A WITH (NOLOCK)
        LEFT OUTER JOIN EVDM_TSIASCustProc AS E WITH (NOLOCK) ON A.CompanySeq = E.CompanySeq AND A.ProcSeq = E.ProcSeq
        LEFT OUTER JOIN _TDAItem AS B WITH (NOLOCK) ON A.CompanySeq = B.CompanySeq AND A.ItemSeq = B.ItemSeq
        LEFT OUTER JOIN _TSIASCustRecv AS C WITH (NOLOCK) ON A.CompanySeq = C.CompanySeq AND A.RecvSeq = C.RecvSeq
        LEFT OUTER JOIN _TPDTool AS T WITH (NOLOCK) ON C.CompanySeq = T.CompanySeq AND C.ToolSeq = T.ToolSeq
        LEFT OUTER JOIN EVDM_TSIASCustRecv AS X WITH (NOLOCK) ON C.CompanySeq = X.CompanySeq AND C.RecvSeq = X.RecvSeq
        LEFT OUTER JOIN (
          SELECT CompanySeq, ProcSeq, MAX(CostType) AS CostType
          FROM _TSIASCustProcItem WITH (NOLOCK)
          GROUP BY CompanySeq, ProcSeq
        ) AS J ON A.CompanySeq = J.CompanySeq AND A.ProcSeq = J.ProcSeq
        WHERE A.CompanySeq = @companySeq
          AND (
            A.ProcSeq = @procSeq
            OR (
              @procSeq = 0
              AND (@custSeq = 0 OR A.CustSeq = @custSeq)
              AND (@procState = 0 OR A.ProcState = @procState)
              AND (@procDeptSeq = 0 OR A.ProcDeptSeq = @procDeptSeq)
              AND (@procEmpSeq = 0 OR A.ProcEmpSeq = @procEmpSeq)
              AND (@pjtSeq = 0 OR A.PJTSeq = @pjtSeq)
              AND C.RecvNo LIKE '%' + @recvNo + '%'
              AND A.ProcNo LIKE @procNo + '%'
              AND A.SerialNo LIKE @serialNo + '%'
              AND A.ProcDate BETWEEN @procDateFrom AND @procDateTo
              AND (@itemName = '' OR B.ItemName LIKE @itemName + '%')
              AND (@itemNo = '' OR B.ItemNo LIKE @itemNo + '%')
              AND (@bizUnit = 0 OR C.BizUnit = @bizUnit)
            )
          )
          AND (@lotNo = '' OR A.LotNo LIKE @lotNo + '%')
          AND (@smExpKind = 0 OR C.SMExpKind = @smExpKind)
          AND (@umGuarantType = 0 OR X.UMGuarantType = @umGuarantType)
          AND (@asProcCd = 0 OR X.ASProcCd = @asProcCd)
          AND (@umCostType = 0 OR J.CostType = @umCostType)
        ORDER BY A.ProcDate DESC, A.ProcSeq DESC
      `);
    return (result.recordset ?? []) as ProcessInquiryRow[];
  }
}
