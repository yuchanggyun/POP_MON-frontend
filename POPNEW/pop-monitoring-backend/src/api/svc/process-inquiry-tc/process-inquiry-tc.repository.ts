import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

/**
 * 서비스처리조회TC (PgmSeq 2003325) 조회 이식.
 *
 * ⚠ B-2 포트-SELECT 경로 (EXEC 금지) — 2026-07-24 SP 소스 실측(evdm.sys.sql_modules):
 * 원 SP `EVDM_SSIASCustProcQuery2`(Svc=2000170/Meth=1, process-inquiry(2002639)와 완전 동일 SP)는
 * 조회 SP이지만 본문 중간에 **실테이블 UPDATE**가 있다:
 *   UPDATE EVDM_TSIASCustProc SET isprog = b.IsProg FROM EVDM_TSIASCustProc a
 *   LEFT OUTER JOIN _TCOMGroupWare b ON ... WorkKind='CustSVCReport'
 * (그룹웨어 결재상태를 조회 시마다 자기테이블에 되쓰는 부작용). 레시피 STEP A #3 규칙에 따라
 * EXEC 금지 — 최종 SELECT만 파라미터화 직접 쿼리로 이식했다(BOMHub `_WEB` 패턴).
 *
 * ⚠ 화면 메타 확인 결과: process-inquiry(2002639)와 process-inquiry-tc(2003325)는
 * `_TCAPgmControls` 조회조건 컨트롤이 완전 동일(42행 1:1 일치, 그리드 컬럼 정의는 DB에 없음 —
 * 런타임 Lua/그리드 바인딩). TC 변형의 컬럼/표시 차이를 DB 메타로 판별 불가 →
 * 레시피 폴백대로 "조회 동일 + 표시만 TC" 로 재구축.
 *
 * ⚠ 부분 이식 — 원 SP 대비 생략된 출력 컬럼(복잡도/부작용 회피 목적):
 *   - ProcPhoto/FileSeq/RepairTime/ToolSeq/ToolNo/ToolName (사진·공구, 목록 화면 비핵심)
 *   - ApprovalStatus/CfmCode (전자결재 상태 — EVDM_TSIASCustProc.IsProg에 의존하는데
 *     그 값 자체가 위 UPDATE로 매 조회시 최신화되던 필드. UPDATE를 건너뛰므로 이 상태는
 *     신뢰할 수 없어 통째로 생략)
 *   - AssureDateTo/AssureDateFr/DurationDay/PartsMailDay/UseTime/FailDate/ClaimedDate/ASCheck
 *     (보증기간 파생, TOP1 서브쿼리 다건 — 목록화면 비핵심)
 *   - InvoiceNoCom/PartsShipDate/DVReqNo/UMChannel/UMCountrySeq (부가정보)
 *   - ToTableName/InOutNo/InOutSeq/InOutType (기타출고 진행연결 — `_SCOMProgressTracking` 호출
 *     + 임시테이블 체인이 필요해 목록 조회 범위 밖으로 판단)
 *   - E.ASProcCd 기반 중복 ASProcName(원 SP가 동일 별칭을 X.ASProcCd 유래와 두 번 SELECT하는
 *     소스 중복 — X.ASProcCd 한 개로 통합)
 *
 * PJTName은 원 SP 그대로 `C.PJTSeq`(=_TSIASCustRecv.PJTseq, 접수 레벨) 기준 — A.PJTSeq(처리
 * 레벨) 아님. 원본 그대로 보존(surgical).
 *
 * _TDAUMinor/_TDASMinor 스칼라 서브쿼리는 (CompanySeq,MinorSeq) 복합키 fan-out 방어를 위해
 * 원 SP에 없는 `TOP 1`을 추가했다(다건 시 원 SP는 "subquery returned more than 1 value"로
 * 크래시 — 웹 포트에서는 결정적 값 1건 반환이 안전).
 */
export type ProcessInquiryTcQuery = {
  companySeq?: number;
  userSeq?: number;
  procSeq?: number;
  procNo?: string;
  serialNo?: string;
  itemName?: string;
  itemNo?: string;
  recvNo?: string;
  lotNo?: string;
  /** 'YYYYMMDD' 또는 'YYYY-MM-DD' — 생략 시 원 SP 기본값(19990101) */
  procDateFrom?: string;
  /** 'YYYYMMDD' 또는 'YYYY-MM-DD' — 생략 시 원 SP 기본값(99991231) */
  procDateTo?: string;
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
};

const toDateKey = (v?: string): string => (v ?? '').replace(/-/g, '').trim();

function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** 무필터 전체스캔 방지: 최근 90일(오늘 기준) YYYYMMDD 범위 (process-cost-inquiry normalizeQuery 패턴). */
function recentDays90(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date(to.getTime() - 90 * 86400000);
  return { fr: ymdCompact(fr), to: ymdCompact(to) };
}

const QUERY = `
SELECT
  A.ProcSeq, A.ProcNo, A.ProcDate, A.ProcState,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ProcState),'') AS ProcStateName,
  A.CustSeq,
  ISNULL((SELECT TOP 1 CustName FROM _TDACust WHERE CompanySeq=@CompanySeq AND CustSeq=A.CustSeq),'') AS CustName,
  A.RecvSeq, C.RecvNo, C.RecvName,
  C.RecvDate, C.RecvTime, C.ReqDate, C.ReqTime, C.ReqName, C.ReqCall,
  A.ItemSeq, B.ItemNo, B.ItemName, B.Spec,
  A.SerialNo, A.LotNo,
  A.ProcDeptSeq,
  ISNULL((SELECT TOP 1 DeptName FROM _TDADept WHERE CompanySeq=@CompanySeq AND DeptSeq=A.ProcDeptSeq),'') AS ProcDeptName,
  A.ProcEmpSeq,
  ISNULL((SELECT TOP 1 EmpName FROM _TDAEmp WHERE CompanySeq=@CompanySeq AND EmpSeq=A.ProcEmpSeq),'') AS ProcEmpName,
  ISNULL((SELECT TOP 1 DeptName FROM _TDADept WHERE CompanySeq=@CompanySeq AND DeptSeq=C.RecvDeptSeq),'') AS RecvDeptName,
  ISNULL((SELECT TOP 1 EmpName FROM _TDAEmp WHERE CompanySeq=@CompanySeq AND EmpSeq=C.RecvEmpSeq),'') AS RecvEmpName,
  C.PJTseq AS PJTSeq,
  ISNULL((SELECT TOP 1 PJTName FROM _TPJTProject WHERE CompanySeq=@CompanySeq AND PJTSeq=C.PJTseq),'') AS PJTName,
  C.BizUnit,
  ISNULL((SELECT TOP 1 BizUnitName FROM _TDABizUnit WHERE CompanySeq=@CompanySeq AND BizUnit=C.BizUnit),'') AS BizUnitName,
  A.ASHClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ASHClass),'') AS ASHClassName,
  A.ASMClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ASMClass),'') AS ASMClassName,
  A.ASLClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ASLClass),'') AS ASLClassName,
  A.ErrHClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ErrHClass),'') AS ErrHClassName,
  A.ErrMClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ErrMClass),'') AS ErrMClassName,
  A.ErrLClass,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=A.ErrLClass),'') AS ErrLClassName,
  A.ASState, A.ASCause, A.ASMeasure, A.ASWorkList, A.Remark,
  C.SMExpKind,
  ISNULL((SELECT TOP 1 MinorName FROM _TDASMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=C.SMExpKind),'') AS SMExpKindName,
  X.UMGuarantType,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=X.UMGuarantType),'') AS UMGuarantTypeName,
  X.ASProcCd,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=X.ASProcCd),'') AS ASProcName,
  J.CostType AS UMCostType,
  ISNULL((SELECT TOP 1 MinorName FROM _TDAUMinor WHERE CompanySeq=@CompanySeq AND MinorSeq=J.CostType),'') AS UMCostTypeName
FROM _TSIASCustProc AS A WITH (NOLOCK)
LEFT OUTER JOIN _TDAItem AS B WITH (NOLOCK) ON A.CompanySeq=B.CompanySeq AND A.ItemSeq=B.ItemSeq
LEFT OUTER JOIN _TSIASCustRecv AS C WITH (NOLOCK) ON A.CompanySeq=C.CompanySeq AND A.RecvSeq=C.RecvSeq
LEFT OUTER JOIN EVDM_TSIASCustRecv AS X WITH (NOLOCK) ON C.CompanySeq=X.CompanySeq AND C.RecvSeq=X.RecvSeq
LEFT OUTER JOIN (
  SELECT CompanySeq, ProcSeq, MAX(CostType) AS CostType
  FROM _TSIASCustProcItem WITH (NOLOCK)
  GROUP BY CompanySeq, ProcSeq
) AS J ON A.CompanySeq=J.CompanySeq AND A.ProcSeq=J.ProcSeq
WHERE A.CompanySeq = @CompanySeq
  AND (
    A.ProcSeq = @ProcSeq
    OR (
      @ProcSeq = 0
      AND (@CustSeq = 0 OR A.CustSeq = @CustSeq)
      AND (@ProcState = 0 OR A.ProcState = @ProcState)
      AND (@ProcDeptSeq = 0 OR A.ProcDeptSeq = @ProcDeptSeq)
      AND (@ProcEmpSeq = 0 OR A.ProcEmpSeq = @ProcEmpSeq)
      AND (@PJTSeq = 0 OR C.PJTseq = @PJTSeq)
      AND (@RecvNo = '' OR C.RecvNo LIKE @RecvNoLike)
      AND (@ProcNo = '' OR A.ProcNo LIKE @ProcNoLike)
      AND (@SerialNo = '' OR A.SerialNo LIKE @SerialNoLike)
      AND A.ProcDate BETWEEN @ProcDate AND @ProcDateTo
      AND (@ItemName = '' OR B.ItemName LIKE @ItemNameLike)
      AND (@ItemNo = '' OR B.ItemNo LIKE @ItemNoLike)
      AND (@BizUnit = 0 OR C.BizUnit = @BizUnit)
    )
  )
  AND (@LotNo = '' OR A.LotNo LIKE @LotNoLike)
  AND (@SMExpKind = 0 OR C.SMExpKind = @SMExpKind)
  AND (@UMGuarantType = 0 OR X.UMGuarantType = @UMGuarantType)
  AND (@ASProcCd = 0 OR X.ASProcCd = @ASProcCd)
  AND (@UMCostType = 0 OR J.CostType = @UMCostType)
ORDER BY A.ProcDate DESC, A.ProcSeq DESC
`;

@Injectable()
export class SvcProcessInquiryTcRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(rawParams: Record<string, string>): Promise<Record<string, unknown>[]> {
    const p = this.parse(rawParams);
    const request = this.mssql
      .request()
      .input('CompanySeq', sql.Int, p.companySeq)
      .input('ProcSeq', sql.Int, p.procSeq)
      .input('CustSeq', sql.Int, p.custSeq)
      .input('ProcState', sql.Int, p.procState)
      .input('ProcDeptSeq', sql.Int, p.procDeptSeq)
      .input('ProcEmpSeq', sql.Int, p.procEmpSeq)
      .input('PJTSeq', sql.Int, p.pjtSeq)
      .input('RecvNo', sql.NVarChar(100), p.recvNo)
      .input('RecvNoLike', sql.NVarChar(102), p.recvNo ? `%${p.recvNo}%` : '')
      .input('ProcNo', sql.NVarChar(20), p.procNo)
      .input('ProcNoLike', sql.NVarChar(21), p.procNo ? `${p.procNo}%` : '')
      .input('SerialNo', sql.NVarChar(20), p.serialNo)
      .input('SerialNoLike', sql.NVarChar(21), p.serialNo ? `${p.serialNo}%` : '')
      .input('ProcDate', sql.NChar(8), p.procDateFrom)
      .input('ProcDateTo', sql.NChar(8), p.procDateTo)
      .input('ItemName', sql.NVarChar(100), p.itemName)
      .input('ItemNameLike', sql.NVarChar(101), p.itemName ? `${p.itemName}%` : '')
      .input('ItemNo', sql.NVarChar(100), p.itemNo)
      .input('ItemNoLike', sql.NVarChar(101), p.itemNo ? `${p.itemNo}%` : '')
      .input('BizUnit', sql.Int, p.bizUnit)
      .input('LotNo', sql.NVarChar(30), p.lotNo)
      .input('LotNoLike', sql.NVarChar(31), p.lotNo ? `${p.lotNo}%` : '')
      .input('SMExpKind', sql.Int, p.smExpKind)
      .input('UMGuarantType', sql.Int, p.umGuarantType)
      .input('ASProcCd', sql.Int, p.asProcCd)
      .input('UMCostType', sql.Int, p.umCostType);

    const result = await request.query(QUERY);
    return result.recordset;
  }

  private parse(raw: Record<string, string>): Required<
    Omit<ProcessInquiryTcQuery, 'userSeq'>
  > & { userSeq: number } {
    const num = (v: string | undefined, def = 0): number => {
      const n = Number(v);
      return Number.isFinite(n) ? n : def;
    };
    const str = (v: string | undefined): string => (v ?? '').trim();

    // 안전장치: 원 SP는 조회조건이 전부 공백이면 전체기간(19990101~99991231)을 스캔한다.
    // 웹에서는 검색조건(처리번호/접수번호/일련번호/품번/품명/LotNo/거래처/처리일자 등)이
    // 전혀 없으면 최근 90일로 강제 제한해 대량행 조회를 방지한다(process-inquiry와 동일 가드).
    const hasFilter = Boolean(
      num(raw.procSeq, 0) ||
        str(raw.recvNo) ||
        str(raw.procNo) ||
        str(raw.serialNo) ||
        str(raw.itemNo) ||
        str(raw.itemName) ||
        str(raw.lotNo) ||
        num(raw.custSeq, 0) ||
        toDateKey(raw.procDateFrom),
    );
    const dateFallback = hasFilter ? { fr: '19990101', to: '99991231' } : recentDays90();

    return {
      companySeq: num(raw.companySeq, 1),
      userSeq: num(raw.userSeq, 0),
      procSeq: num(raw.procSeq, 0),
      procNo: str(raw.procNo),
      serialNo: str(raw.serialNo),
      itemName: str(raw.itemName),
      itemNo: str(raw.itemNo),
      recvNo: str(raw.recvNo),
      lotNo: str(raw.lotNo),
      procDateFrom: toDateKey(raw.procDateFrom) || dateFallback.fr,
      procDateTo: toDateKey(raw.procDateTo) || dateFallback.to,
      custSeq: num(raw.custSeq, 0),
      procState: num(raw.procState, 0),
      procDeptSeq: num(raw.procDeptSeq, 0),
      procEmpSeq: num(raw.procEmpSeq, 0),
      pjtSeq: num(raw.pjtSeq, 0),
      bizUnit: num(raw.bizUnit, 0),
      smExpKind: num(raw.smExpKind, 0),
      umGuarantType: num(raw.umGuarantType, 0),
      asProcCd: num(raw.asProcCd, 0),
      umCostType: num(raw.umCostType, 0),
    };
  }
}
