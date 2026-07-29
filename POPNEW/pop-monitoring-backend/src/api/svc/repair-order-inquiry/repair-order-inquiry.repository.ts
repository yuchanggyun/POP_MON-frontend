import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

/**
 * 조회조건 — evdm_SSIASCustWorkOrderListQuery의 OPENXML(/ROOT/DataBlock1) 필드 그대로.
 * SP 소스 실측(2026-07-24, .206:14233/evdm sys.sql_modules): 실테이블 쓰기 없음(SELECT 전용).
 */
export interface RepairOrderInquiryFilter {
  frDate: string; // 완료일자(FinishDate) 시작 YYYYMMDD
  toDate: string; // 완료일자(FinishDate) 종료 YYYYMMDD
  custSeq: number; // 거래처
  itemNo: string; // 품번 (전방일치)
  recvNo: string; // 접수번호 (부분일치)
  bizUnit: number; // 사업부문
  workOrderDateFr: string; // 지시일자 시작 YYYYMMDD
  workOrderDateTo: string; // 지시일자 종료 YYYYMMDD
  chargeType: number; // 유/무상 코드
  itemSeq: number; // 작업명(품목)
  costType: number; // 비용구분 코드
  lotNo: string; // Lot No (전방일치)
  userSeq: number; // 로그인 사용자(담당자 점프용, 미로그인 시 0)
}

/** SP 최종 SELECT 컬럼 그대로(39열, PascalCase 유지 — 별도 매핑 계층 없음) */
export interface RepairOrderRow {
  WorkOrderSeq: number;
  RecvSeq: number;
  RecvNo: string;
  LotNo: string;
  ItemClassName: string;
  SerialNo: string;
  WorkOrderDate: string;
  EmpSeq: number;
  EmpName: string;
  DeptSeq: number;
  DeptName: string;
  ItemSeq: number;
  ItemNo: string;
  ItemName: string;
  LaborCost: number;
  /** 원천 EVDM_TSIASCustWorkOder.IsFinish nchar(2) — .206 sys.columns 실측(2026-07-24): 정수 아닌 문자 '0'/'1'(trim 처리). */
  IsFinish: string;
  FinishDate: string;
  ChargeType: number;
  CustSeq: number;
  CustName: string;
  WorkOrder: string;
  Remark: string;
  BizUnit: number;
  BizUnitName: string;
  PJTSeq: number;
  PJTNo: string;
  DelvSeq: number;
  DelvNo: string;
  DelvEmpSeq: number;
  DelvEmpName: string;
  DelvDeptSeq: number;
  DelvDeptName: string;
  CustNo: string;
  CCtrSeq: number;
  UMCCtrKind: number;
  UMCCtrKindName: string;
  CCtrName: string;
  CostType: number;
  CostTypeName: string;
  RecvName: string;
}

/** 회사 고정(단일 법인) */
const COMPANY_SEQ = 1;

/**
 * SP 자체 타임아웃 대비 방어선(defense-in-depth). 아래 최적화 포트-SELECT는 광범위 조회도
 * <3초로 끝나지만(실측 2.4s/36,058행), 격리된 전용 풀(MssqlService.requestWithTimeout)을 유지해
 * 공용 풀(MSSQL_REQUEST_TIMEOUT=30s)과 독립적인 상한을 둔다(회귀 시 500 마스킹 방지).
 */
export const REPAIR_ORDER_INQUIRY_TIMEOUT_MS = Number(
  process.env.SVC_REPAIR_ORDER_INQUIRY_TIMEOUT_MS ?? 120_000,
);

/**
 * 최적화 포트-SELECT — 원 SP `evdm_SSIASCustWorkOrderListQuery`와 결과 동치(정합 실증:
 * db206 협범위·광범위 다조건에서 행수·전 컬럼값 완전 일치, svcw-repair-order-optimize-report.md).
 *
 * 원 SP는 >120s로 타임아웃했다. 근본원인은 배포 브리프가 지목한 _fnAdmEmpOrd 3회가 아니라
 * **배송 파생테이블(DD)이 외부 행마다 재계산(nested-loop recompute)** 되던 것이었다(실측:
 * DD 조인만으로 count에 20s, 전체 106s). 최적화 2축:
 *   1) DD(배송 MAX 서브쿼리)를 #DD에 1회 실체화 + RecvSeq 클러스터드 인덱스 → 재계산 제거(주효).
 *   2) _fnAdmEmpOrd(@CompanySeq,'') 테이블함수를 #EmpOrd에 1회 실체화 + EmpSeq 인덱스
 *      → 조인 B·Delv 부서 룩업을 인덱스 시크로. (@BaseDate 인자는 원 SP처럼 전부 ''=오늘 고정.)
 *   3) 상관 스칼라 서브쿼리(_TDABizUnit·_TPJTProject·_TDAUMinor 코드→명) → LEFT JOIN.
 *      ⚠_TDAUMinor는 (CompanySeq,MinorSeq) 복합키 — 조인키에 CompanySeq 포함(fan-out 방지).
 *      세 차원 키 모두 유니크 실증(중복 0)이라 조인 fan-out 없음.
 * 출력 컬럼(39열)·순서·이름, WHERE 필터, NOLOCK, ORDER BY는 원 SP와 동일하게 유지한다.
 *
 * #temp 재사용 안전: 전용 풀은 커넥션을 재사용하므로(reset 없음) 배치 선두에서 DROP IF EXISTS.
 */
const PORT_SELECT_SQL = `
IF OBJECT_ID('tempdb..#EmpOrd') IS NOT NULL DROP TABLE #EmpOrd;
SELECT EmpSeq, DeptSeq, DeptName INTO #EmpOrd FROM _fnAdmEmpOrd(@CompanySeq, '');
CREATE CLUSTERED INDEX ix_EmpOrd ON #EmpOrd(EmpSeq);

IF OBJECT_ID('tempdb..#DD') IS NOT NULL DROP TABLE #DD;
SELECT DISTINCT Delv.CompanySeq, Recv.RecvSeq, MAX(Delv.DelvSeq) AS DelvSeq
  INTO #DD
  FROM _TSIASCustRecv AS Recv WITH(NOLOCK)
  LEFT OUTER JOIN _TPUDelvItem AS Delv WITH(NOLOCK)
       ON Delv.CompanySeq = Recv.CompanySeq AND Delv.PJTSeq = Recv.PJTseq
  WHERE Recv.RecvNo = '' OR RecvNo LIKE @RecvNo + '%'
  GROUP BY Delv.CompanySeq, Recv.RecvSeq;
CREATE CLUSTERED INDEX ix_DD ON #DD(RecvSeq);

SELECT ISNULL(A.WorkOrderSeq, 0) AS WorkOrderSeq, ISNULL(A.RecvSeq, 0) AS RecvSeq,
 ISNULL(Recv.RecvNo, 0) AS RecvNo, ISNULL(Recv.LotNo, '') AS LotNo, ISNULL(Recv.LotNo, '') AS ItemClassName,
 ISNULL(Recv.SerialNo, '') AS SerialNo, ISNULL(A.WorkOrderDate, '') AS WorkOrderDate,
 ISNULL(A.EmpSeq, 0) AS EmpSeq, ISNULL(Emp.EmpName, '') AS EmpName, ISNULL(B.DeptSeq, 0) AS DeptSeq,
 ISNULL(B.DeptName, '') AS DeptName, ISNULL(A.ItemSeq, 0) AS ItemSeq, ISNULL(Item.ItemNo, '') AS ItemNo,
 ISNULL(Item.ItemName, '') AS ItemName, ISNULL(A.LaborCost, 0) AS LaborCost, ISNULL(A.IsFinish, 0) AS IsFinish,
 ISNULL(A.FinishDate, '') AS FinishDate, ISNULL(A.ChargeType, 0) AS ChargeType, ISNULL(A.CustSeq, 0) AS CustSeq,
 ISNULL(Cust.CustName, '') AS CustName, ISNULL(A.WorkOrder, '') AS WorkOrder, ISNULL(A.Remark, '') AS Remark,
 ISNULL(Recv.BizUnit, '') AS BizUnit, ISNULL(bu.BizUnitName, '') AS BizUnitName,
 ISNULL(Recv.PJTseq, 0) AS PJTSeq, ISNULL(pj.PJTNo, '') AS PJTNo,
 ISNULL(DelvM.DelvSeq, 0) AS DelvSeq, ISNULL(DelvM.DelvNo, '') AS DelvNo,
 ISNULL((SELECT EmpSeq FROM _TCAUser WHERE CompanySeq = @CompanySeq AND UserSeq = @UserSeq), 0) AS DelvEmpSeq,
 ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @CompanySeq AND EmpSeq = (SELECT EmpSeq FROM _TCAUser WHERE CompanySeq = @CompanySeq AND UserSeq = @UserSeq)), '') AS DelvEmpName,
 ISNULL((SELECT DeptSeq FROM #EmpOrd WHERE EmpSeq = (SELECT EmpSeq FROM _TCAUser WHERE CompanySeq = @CompanySeq AND UserSeq = @UserSeq)), 0) AS DelvDeptSeq,
 ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @CompanySeq AND DeptSeq = (SELECT DeptSeq FROM #EmpOrd WHERE EmpSeq = (SELECT EmpSeq FROM _TCAUser WHERE CompanySeq = @CompanySeq AND UserSeq = @UserSeq))), '') AS DelvDeptName,
 ISNULL(Cust.CustNo, '') AS CustNo, ISNULL(A.CCtrSeq, 0) AS CCtrSeq, ISNULL(CCtr.UMCCtrKind, 0) AS UMCCtrKind,
 ISNULL(umk.MinorName, '') AS UMCCtrKindName, ISNULL(CCtr.CCtrName, '') AS CCtrName,
 ISNULL(A.CostType, 0) AS CostType, ISNULL(Cost.MinorName, '') AS CostTypeName,
 ISNULL(Recv.RecvName, '') AS RecvName
FROM EVDM_TSIASCustWorkOder AS A WITH(NOLOCK)
LEFT OUTER JOIN _TDAItem  AS Item WITH(NOLOCK) ON A.CompanySeq = Item.CompanySeq AND A.ItemSeq = Item.ItemSeq
LEFT OUTER JOIN _TDAEmp   AS Emp  WITH(NOLOCK) ON A.CompanySeq = Emp.CompanySeq  AND A.EmpSeq  = Emp.EmpSeq
LEFT OUTER JOIN _TDACust  AS Cust WITH(NOLOCK) ON A.CompanySeq = Cust.CompanySeq AND A.CustSeq = Cust.CustSeq
LEFT OUTER JOIN _TSIASCustRecv AS Recv WITH(NOLOCK) ON A.CompanySeq = Recv.CompanySeq AND A.RecvSeq = Recv.RecvSeq
LEFT OUTER JOIN #DD AS DD ON DD.RecvSeq = A.RecvSeq
LEFT OUTER JOIN _TPUDelv AS DelvM WITH(NOLOCK) ON DD.CompanySeq = DelvM.CompanySeq AND DD.DelvSeq = DelvM.DelvSeq
LEFT OUTER JOIN #EmpOrd AS B ON B.EmpSeq = A.EmpSeq
LEFT OUTER JOIN _TDAUMinor AS Cost WITH(NOLOCK) ON A.CompanySeq = Cost.CompanySeq AND A.CostType = Cost.MinorSeq
LEFT OUTER JOIN _TDACCtr AS CCtr WITH(NOLOCK) ON A.CompanySeq = CCtr.CompanySeq AND A.CCtrSeq = CCtr.CCtrSeq
LEFT OUTER JOIN _TDABizUnit  AS bu  WITH(NOLOCK) ON bu.CompanySeq  = @CompanySeq AND bu.BizUnit  = Recv.BizUnit
LEFT OUTER JOIN _TPJTProject AS pj  WITH(NOLOCK) ON pj.CompanySeq  = @CompanySeq AND pj.PJTseq   = Recv.PJTseq
LEFT OUTER JOIN _TDAUMinor   AS umk WITH(NOLOCK) ON umk.CompanySeq = @CompanySeq AND umk.MinorSeq = CCtr.UMCCtrKind
WHERE A.CompanySeq = @CompanySeq
 AND (@CustSeq = 0  OR A.CustSeq = @CustSeq)
 AND (@ItemNo  = '' OR Item.ItemNo Like @ItemNo + '%')
 AND (@FrDate  = '' OR A.FinishDate >= @FrDate)
 AND (@ToDate  = '' OR A.FinishDate <= @ToDate)
 AND (@WorkOrderDateFr = '' OR A.WorkOrderDate >= @WorkOrderDateFr)
 AND (@WorkOrderDateTo = '' OR A.WorkOrderDate <= @WorkOrderDateTo)
 AND (@RecvNo  = '' OR Recv.RecvNo LIKE '%' + @RecvNo + '%')
 AND (@BizUnit = 0  OR Recv.BizUnit = @BizUnit)
 AND (@ChargeType = 0 OR A.ChargeType = @ChargeType)
 AND (@ItemSeq = 0  OR A.ItemSeq = @ItemSeq)
 AND (@LotNo   = '' OR Recv.LotNo LIKE @LotNo + '%')
ORDER BY A.WorkOrderDate, A.FinishDate
`;

@Injectable()
export class SvcRepairOrderInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(filter: RepairOrderInquiryFilter): Promise<RepairOrderRow[]> {
    const request = (
      await this.mssql.requestWithTimeout(REPAIR_ORDER_INQUIRY_TIMEOUT_MS)
    )
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('UserSeq', sql.Int, filter.userSeq)
      .input('FrDate', sql.NVarChar(8), filter.frDate)
      .input('ToDate', sql.NVarChar(8), filter.toDate)
      .input('WorkOrderDateFr', sql.NChar(8), filter.workOrderDateFr)
      .input('WorkOrderDateTo', sql.NChar(8), filter.workOrderDateTo)
      .input('CustSeq', sql.Int, filter.custSeq)
      .input('ItemNo', sql.NVarChar(50), filter.itemNo)
      .input('RecvNo', sql.NVarChar(50), filter.recvNo)
      .input('BizUnit', sql.Int, filter.bizUnit)
      .input('ChargeType', sql.Int, filter.chargeType)
      .input('ItemSeq', sql.Int, filter.itemSeq)
      .input('LotNo', sql.NVarChar(50), filter.lotNo);

    // 다중문(#temp 실체화 + 최종 SELECT) 배치 — mssql은 recordset을 마지막 결과셋으로 채운다.
    const rs = await request.query(PORT_SELECT_SQL);

    const rows = (rs.recordset ?? []) as RepairOrderRow[];
    // IsFinish는 nchar(2) 고정폭 — trim 없이 넘기면 프론트 zod string 검증에서
    // 후행 공백 불일치가 생길 수 있어 여기서 trim 처리.
    return rows.map((r) => ({ ...r, IsFinish: (r.IsFinish ?? '').trim() }));
  }
}
