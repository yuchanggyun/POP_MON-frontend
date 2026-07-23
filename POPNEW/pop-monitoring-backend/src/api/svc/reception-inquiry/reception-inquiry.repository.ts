import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface ReceptionInquiryFilter {
  companySeq: number;
  custSeq: number;
  recvDeptSeq: number;
  recvEmpSeq: number;
  deptSeq: number;
  empSeq: number;
  pjtSeq: number;
  bizUnit: number;
  itemSeq: number;
  smExpKind: number;
  asMClass: number;
  asLClass: number;
  asProcCd: number;
  recvNo: string;
  reqName: string;
  lotNo: string;
  serialNo: string;
  itemNo: string;
  suffName: string;
  recvDateFr: string;
  recvDateTo: string;
  reqDateFr: string;
  reqDateTo: string;
}

@Injectable()
export class SvcReceptionInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 서비스접수조회 (evdm_SSIASCustRecvListQuery, PgmSeq 2002624) 포트-SELECT.
   * ⚠ 원 SP는 호출 시마다 EVDM_TSIASCustRecv 실테이블에 결재상태(isprog) UPDATE 부작용이 있어
   * (svc-phase2-recipe STEP A 부작용 검사 결과) EXEC 대신 최종 SELECT만 파라미터화 이식했다(B-2).
   * 생략: F(EVDM_TSIASCustRecv 중복 JOIN, 원 SP에서도 SELECT/WHERE 어디서도 미참조 — 죽은 JOIN) /
   *       ChargeTypeName(행 값이 아닌 입력필터 @ChargeType으로 계산되어 전 행 동일값 — 그리드 컬럼 의미 없음).
   */
  async query(f: ReceptionInquiryFilter): Promise<Record<string, unknown>[]> {
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, f.companySeq)
      .input('CustSeq', sql.Int, f.custSeq)
      .input('RecvDeptSeq', sql.Int, f.recvDeptSeq)
      .input('RecvEmpSeq', sql.Int, f.recvEmpSeq)
      .input('DeptSeq', sql.Int, f.deptSeq)
      .input('EmpSeq', sql.Int, f.empSeq)
      .input('PJTseq', sql.Int, f.pjtSeq)
      .input('BizUnit', sql.Int, f.bizUnit)
      .input('ItemSeq', sql.Int, f.itemSeq)
      .input('SMExpKind', sql.Int, f.smExpKind)
      .input('ASMClass', sql.Int, f.asMClass)
      .input('ASLClass', sql.Int, f.asLClass)
      .input('ASProcCd', sql.Int, f.asProcCd)
      .input('RecvNo', sql.NVarChar(20), f.recvNo)
      .input('ReqName', sql.NVarChar(100), f.reqName)
      .input('LotNo', sql.NVarChar(100), f.lotNo)
      .input('SerialNo', sql.NVarChar(20), f.serialNo)
      .input('ItemNo', sql.NVarChar(100), f.itemNo)
      .input('SuffName', sql.NVarChar(100), f.suffName)
      .input('RecvDateFr', sql.NChar(8), f.recvDateFr)
      .input('RecvDateTo', sql.NChar(8), f.recvDateTo)
      .input('ReqDate', sql.NChar(8), f.reqDateFr)
      .input('ReqDateTo', sql.NChar(8), f.reqDateTo).query(`
      SELECT DISTINCT
        A.RecvSeq AS recvSeq, A.RecvNo AS recvNo, A.ASHClass AS asHClass, A.ASMClass AS asMClass, A.ASLClass AS asLClass,
        A.RecvDate AS recvDate, A.RecvTime AS recvTime, A.RecvDeptSeq AS recvDeptSeq, A.RecvEmpSeq AS recvEmpSeq,
        A.ReqDate AS reqDate, A.ReqTime AS reqTime, A.ReqName AS reqName, A.ReqCall AS reqCall,
        A.DeptSeq AS deptSeq, A.EmpSeq AS empSeq, A.ChargeType AS chargeType, A.PJTseq AS pjtSeq,
        A.ItemSeq AS itemSeq, A.SerialNo AS serialNo, A.Remark AS remark, A.ASState AS asState,
        A.CustSeq AS custSeq, A.DVPlaceSeq AS dvPlaceSeq,
        ISNULL((SELECT Owner FROM _TDACust WHERE CompanySeq = @CompanySeq AND CustSeq = A.CustSeq), '') AS owner,
        ISNULL((SELECT CustName FROM _TDACust WHERE CompanySeq = @CompanySeq AND CustSeq = A.CustSeq), '') AS custName,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = A.ASHClass), '') AS asHClassName,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = A.ASMClass), '') AS asMClassName,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = A.ASLClass), '') AS asLClassName,
        ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @CompanySeq AND DeptSeq = A.RecvDeptSeq), '') AS recvDeptName,
        ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @CompanySeq AND EmpSeq = A.RecvEmpSeq), '') AS recvEmpName,
        ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @CompanySeq AND DeptSeq = A.DeptSeq), '') AS deptName,
        ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @CompanySeq AND EmpSeq = A.EmpSeq), '') AS empName,
        ISNULL((SELECT PJTName FROM _TPJTProject WHERE CompanySeq = @CompanySeq AND PJTSeq = A.PJTseq), '') AS pjtName,
        ISNULL((SELECT BizUnitName FROM _TDABizUnit WHERE CompanySeq = @CompanySeq AND BizUnit = A.BizUnit), '') AS bizUnitName,
        ISNULL(B.ItemName, '') AS itemName, ISNULL(B.ItemNo, '') AS itemNo, ISNULL(B.Spec, '') AS spec,
        ISNULL(A.LotNo, '') AS lotNo, ISNULL(Recv.SuffName, '') AS suffName, ISNULL(A.RecvName, '') AS recvName,
        ISNULL(A.DelvCondition, '') AS delvCondition, ISNULL(A.FinishExpDate, GETDATE()) AS finishExpDate,
        ISNULL(A.Addr, '') AS address, ISNULL(A.BizUnit, 0) AS bizUnit,
        ISNULL(C.WorkProcAreaCd, 0) AS workProcAreaCd, ISNULL(A.ToolSeq, 0) AS toolSeq,
        ISNULL((SELECT ToolNo FROM _TPDTool WHERE CompanySeq = @CompanySeq AND ToolSeq = A.ToolSeq), '') AS toolNo,
        ISNULL(C.FileSeq, 0) AS fileSeq, ISNULL(Recv.ASProcCd, 0) AS asProcCd,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = Recv.UMGuarantType), '') AS umGuarantTypeName,
        ISNULL(A.DelvCondition, 0) AS delvConditionCd,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = A.DelvCondition), '') AS delvConditionName,
        ISNULL(Recv.UMGuarantType, 0) AS umGuarantType,
        ISNULL(D.DVPlaceName, '') AS dvPlaceName, ISNULL(D.ClientName, '') AS dvPlaceEmpName,
        ISNULL(D.Addr1 + D.Addr2, '') AS dvPlaceAddr,
        ISNULL((SELECT MinorName FROM _TDAUMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = Recv.ASProcCd), '') AS asProcName,
        A.SMExpKind AS smExpKind,
        ISNULL((SELECT MinorName FROM _TDASMinor WHERE CompanySeq = @CompanySeq AND MinorSeq = A.SMExpKind), '') AS smExpKindName,
        ISNULL(E.ProcSeq, 0) AS procSeq,
        ISNULL((SELECT MAX(ReqSeq) FROM evdm_TLGInOutReqItem WHERE CompanySeq = @CompanySeq AND RecvSeq = A.RecvSeq), 0) AS reqSeq,
        ISNULL(I.InvoiceDate, '') AS inOutDate,
        ISNULL((SELECT TOP 1 AssureDateTo FROM EVDM_TSIASAssure WHERE SourceKeySeq = Recv.SourceKeySeq AND SourceKeySerl = Recv.SourceKeySerl AND CompanySeq = @CompanySeq ORDER BY LastDateTime DESC), '') AS assureDateTo,
        ISNULL((SELECT TOP 1 AssureDateFr FROM EVDM_TSIASAssure WHERE SourceKeySeq = Recv.SourceKeySeq AND SourceKeySerl = Recv.SourceKeySerl AND CompanySeq = @CompanySeq ORDER BY LastDateTime DESC), '') AS assureDateFr,
        ISNULL(E.ProcNo, '') AS procNo,
        DATEDIFF(DAY, (SELECT TOP 1 AssureDateFr FROM EVDM_TSIASAssure WHERE SourceKeySeq = Recv.SourceKeySeq AND SourceKeySerl = Recv.SourceKeySerl AND CompanySeq = @CompanySeq ORDER BY LastDateTime DESC), A.RecvDate) AS useDay,
        Recv.ASCheck AS asCheck, Recv.FailDate AS failDate, Recv.ClaimedDate AS claimedDate, Recv.UseTime AS useTime,
        CASE WHEN (Recv.IsProg = 0 OR ISNULL(Recv.IsProg, '') = '') THEN N'미상신'
             WHEN (Recv.IsProg = 1) THEN N'결재 상신'
        END AS approvalStatus
      FROM _TSIASCustRecv AS A WITH (NOLOCK)
      LEFT OUTER JOIN _TDAItem AS B WITH (NOLOCK) ON A.CompanySeq = B.CompanySeq AND A.ItemSeq = B.ItemSeq
      LEFT OUTER JOIN EVDM_TSIASCustRecv AS Recv WITH (NOLOCK) ON A.CompanySeq = Recv.CompanySeq AND A.RecvSeq = Recv.RecvSeq
      LEFT OUTER JOIN EVDM_TSIASCustRecvExtraData AS C WITH (NOLOCK) ON A.CompanySeq = C.CompanySeq AND A.RecvSeq = C.RecvSeq
      LEFT OUTER JOIN _TSLDeliveryCust AS D WITH (NOLOCK) ON A.CompanySeq = D.CompanySeq AND A.DVPlaceSeq = D.DVPlaceSeq
      LEFT OUTER JOIN _TSIASCustProc AS E WITH (NOLOCK) ON A.CompanySeq = E.CompanySeq AND A.RecvSeq = E.RecvSeq
      LEFT OUTER JOIN _TSLInvoice AS I WITH (NOLOCK) ON I.CompanySeq = Recv.CompanySeq AND I.InvoiceSeq = Recv.SourceKeySeq AND Recv.InOutType = 2000115001
      WHERE A.CompanySeq = @CompanySeq
        AND (@CustSeq = 0 OR A.CustSeq = @CustSeq)
        AND (@RecvDeptSeq = 0 OR A.RecvDeptSeq = @RecvDeptSeq)
        AND (@RecvEmpSeq = 0 OR A.RecvEmpSeq = @RecvEmpSeq)
        AND (@DeptSeq = 0 OR A.DeptSeq = @DeptSeq)
        AND (@EmpSeq = 0 OR A.EmpSeq = @EmpSeq)
        AND (@PJTseq = 0 OR A.PJTseq = @PJTseq)
        AND (@BizUnit = 0 OR A.BizUnit = @BizUnit)
        AND A.RecvNo LIKE @RecvNo + '%'
        AND A.ReqName LIKE @ReqName + '%'
        AND (@LotNo = '' OR A.LotNo LIKE @LotNo + '%')
        AND A.SerialNo LIKE @SerialNo + '%'
        AND A.RecvDate BETWEEN @RecvDateFr AND @RecvDateTo
        AND A.ReqDate BETWEEN @ReqDate AND @ReqDateTo
        AND (@ItemSeq = 0 OR A.ItemSeq = @ItemSeq)
        AND (@ItemNo = '' OR B.ItemNo LIKE @ItemNo + '%')
        AND (@SuffName = '' OR Recv.SuffName LIKE @SuffName + '%')
        AND (@SMExpKind = 0 OR A.SMExpKind = @SMExpKind)
        AND (@ASMClass = 0 OR A.ASMClass = @ASMClass)
        AND (@ASLClass = 0 OR A.ASLClass = @ASLClass)
        AND (@ASProcCd = 0 OR Recv.ASProcCd = @ASProcCd)
      ORDER BY A.RecvDate DESC, A.RecvNo DESC
    `);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}
