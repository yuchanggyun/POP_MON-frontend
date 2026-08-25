import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 서비스처리(2000042 FrmSIASCustProc_evdm) 수정 로드용 조회 — 마스터 + 그리드 5종.
 *
 * 원화면 조회 6종의 SP 체인(측정: ERP-DB-MAIN / EVDMCommon·EVDM · 2026-08-25 · READ-ONLY,
 * core.prod_readonly — _TCAServiceMethodScript M=1 실측):
 *   마스터   @2000177/M=1 → `evdm_SSIASCustProcQuery2`
 *   투입자재 @2000175/M=1 → `EVDM_SSIASCustProcItemQuery` (WorkingTag='Q1' — CostType=8907001 부품비)
 *   부대비매출 @2000210/M=1 → 같은 SP (WorkingTag='Q2' — CostType<>8907001)
 *   작업시간 @2000176/M=1 → `EVDM_SSIASCustProcWorkQuery`
 *   부대비매입 @2000357/M=1 → `EVDM_SSIASCustProcItemBuyQuery`
 *   품질관리 @2000410/M=1 → `evdm_SSIASCustProcQcQuery` (★DataBlock9 — 저장과 동일)
 *
 * ⚠ 마스터 `evdm_SSIASCustProcQuery2` 는 최종 SELECT 직전 실테이블 UPDATE 부작용이 있다:
 *   `UPDATE EVDM_TSIASCustProc SET isprog = b.IsProg FROM ... _TCOMGroupWare ...`
 *   (process-inquiry 와 동일 SP·동일 함정) → **EXEC 금지, 포트-SELECT**로 이식한다.
 *   그리드 4종은 본문 전수 감사 결과 실테이블 쓰기 0(#temp 뿐) — EXEC 직결.
 *
 * 포트-SELECT 는 표시 가공 최소화 원칙(BOMHub Qty 0→NULL 변조 실사고 교훈)으로 **저장 계약
 * 필드는 원값(raw)** 을 돌려주고, 이름류(ISNULL '' 감싼 *Name)는 SEQ+NAME 복원용 표시 전용이다.
 * 원 SP 파생 중 기타출고 연동(InOutSeq/InOutNo — _SCOMProgressTracking 체인)은 이식하지 않았다
 * (process-inquiry 선례와 동일한 부분 이식 — 조회 전용 표시라 수정 로드에 불필요).
 *
 * ⚠ 탭 분배 계약(원화면 동일): 저장은 두 탭 모두 같은 테이블(_TSIASCustProcItem)에 쓰고,
 * 재조회 시 CostType=8907001(부품비)만 투입자재 탭(Q1), 그 외는 부대비매출 탭(Q2)으로 온다 —
 * 입력 당시의 탭과 무관하게 CostType 기준으로 재분배된다.
 */
const COMPANY_SEQ = 1;
const PROCESS_PGM_SEQ = 2000042;
const ITEM_SP = 'EVDM_SSIASCustProcItemQuery';
const WORK_SP = 'EVDM_SSIASCustProcWorkQuery';
const BUY_SP = 'EVDM_SSIASCustProcItemBuyQuery';
const QC_SP = 'evdm_SSIASCustProcQcQuery';
const ITEM_SERVICE_SEQ = 2000175;
const EXPENSE_SALES_SERVICE_SEQ = 2000210;
const WORK_SERVICE_SEQ = 2000176;
const BUY_SERVICE_SEQ = 2000357;
const QC_SERVICE_SEQ = 2000410;

@Injectable()
export class SvcProcessQueryRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 마스터 단건 — 포트-SELECT(원 SP 의 isprog UPDATE 부작용 회피). ProcSeq 정확 일치.
   * 반환: 저장 계약 필드 원값 + SEQ+NAME 복원용 이름 + 접수 파생 표시(RO) + CfmCode(결재상태 문자).
   */
  async queryMaster(procSeq: number): Promise<Record<string, unknown>[]> {
    const result = await this.mssql
      .request()
      .input('companySeq', sql.Int, COMPANY_SEQ)
      .input('procSeq', sql.Int, procSeq).query(`
        SELECT
          A.ProcSeq, A.ProcNo, A.CustSeq, A.RecvSeq, A.ProcState,
          A.ProcDate, A.ProcTitme, A.ProcDeptSeq, A.ProcEmpSeq, A.PJTSeq,
          A.ItemSeq, A.SerialNo, A.ASHClass, A.ASMClass, A.ASLClass,
          A.ErrHClass, A.ErrMClass, A.ErrLClass,
          A.Remark, A.ASState, A.ASCause, A.ASMeasure, A.ASWorkList,
          ISNULL(A.LotNo, '') AS LotNo,
          ISNULL(E.ProcPhoto, '') AS ProcPhoto,
          ISNULL(E.FileSeq, 0) AS FileSeq,
          ISNULL(E.RepairTime, 0) AS RepairTime,
          ISNULL(E.InvoiceNoCom, '') AS InvoiceNoCom,
          ISNULL(E.PartsShipDate, '') AS PartsShipDate,
          ISNULL(E.ASProcCd, 0) AS ASProcCd,
          ISNULL((SELECT CustName FROM _TDACust WHERE CompanySeq = @companySeq AND CustSeq = A.CustSeq), '') AS CustName,
          ISNULL((SELECT DeptName FROM _TDADept WHERE CompanySeq = @companySeq AND DeptSeq = A.ProcDeptSeq), '') AS ProcDeptName,
          ISNULL((SELECT EmpName FROM _TDAEmp WHERE CompanySeq = @companySeq AND EmpSeq = A.ProcEmpSeq), '') AS ProcEmpName,
          -- 원 SP 는 PJTName 을 C.PJTSeq(접수)로 표시하나, 여기선 A.PJTSeq(처리 자신의 저장 키)
          -- 복원이 목적이라 A 기준으로 이름을 붙인다(표시 전용 — 저장은 SEQ 만 쓴다).
          ISNULL((SELECT PJTName FROM _TPJTProject WHERE CompanySeq = @companySeq AND PJTSeq = A.PJTSeq), '') AS PJTName,
          ISNULL(B.ItemName, '') AS ItemName, ISNULL(B.ItemNo, '') AS ItemNo, ISNULL(B.Spec, '') AS Spec,
          ISNULL(C.RecvNo, '') AS RecvNo, ISNULL(C.RecvName, '') AS RecvName,
          ISNULL(C.RecvDate, '') AS RecvDate, ISNULL(C.RecvTime, '') AS RecvTime,
          ISNULL(C.ReqDate, '') AS ReqDate, ISNULL(C.ReqTime, '') AS ReqTime,
          ISNULL(C.ReqName, '') AS ReqName, ISNULL(C.ReqCall, '') AS ReqCall,
          ISNULL(X.ASCheck, '') AS ASCheck,
          ISNULL((SELECT TOP 1
                    CASE WHEN (Cfm.CfmCode = 0 OR ISNULL(Cfm.CfmCode, '') = '') THEN N'미상신'
                         WHEN Cfm.CfmCode = 5 THEN N'결재진행중'
                         WHEN Cfm.CfmCode = 1 THEN N'결재상신'
                    END
                  FROM _TSIASCustProc_Confirm AS Cfm WITH (NOLOCK)
                  WHERE Cfm.CompanySeq = A.CompanySeq AND Cfm.CfmSeq = A.ProcSeq), N'미상신') AS CfmCode
        FROM _TSIASCustProc AS A WITH (NOLOCK)
        LEFT OUTER JOIN EVDM_TSIASCustProc AS E WITH (NOLOCK) ON A.CompanySeq = E.CompanySeq AND A.ProcSeq = E.ProcSeq
        LEFT OUTER JOIN _TDAItem AS B WITH (NOLOCK) ON A.CompanySeq = B.CompanySeq AND A.ItemSeq = B.ItemSeq
        LEFT OUTER JOIN _TSIASCustRecv AS C WITH (NOLOCK) ON A.CompanySeq = C.CompanySeq AND A.RecvSeq = C.RecvSeq
        LEFT OUTER JOIN EVDM_TSIASCustRecv AS X WITH (NOLOCK) ON C.CompanySeq = X.CompanySeq AND C.RecvSeq = X.RecvSeq
        WHERE A.CompanySeq = @companySeq AND A.ProcSeq = @procSeq
      `);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /** 표준 8-param 봉투 EXEC (조회 — WorkingTag 는 Item 만 Q1/Q2 분기, 나머지는 미사용) */
  private async execQuery(
    sp: string,
    serviceSeq: number,
    workingTag: string,
    xml: string,
  ): Promise<Record<string, unknown>[]> {
    const result = await this.mssql
      .request()
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 2)
      .input('ServiceSeq', sql.Int, serviceSeq)
      .input('WorkingTag', sql.NVarChar(10), workingTag)
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, 0)
      .input('PgmSeq', sql.Int, PROCESS_PGM_SEQ)
      .execute(sp);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /**
   * 투입자재(Q1: CostType=8907001 부품비) / 부대비매출(Q2: 그 외) — DataBlock1 {ProcSeq}.
   * DML-0(순수 SELECT) 실측 → EXEC 직결. VATRate 는 EVDM 확장(EVDM_TSIASCustProcItem) 원값.
   */
  async queryItems(procSeq: number, tab: 'Q1' | 'Q2'): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock1><ProcSeq>${escapeXml(procSeq)}</ProcSeq></DataBlock1></ROOT>`;
    const serviceSeq = tab === 'Q1' ? ITEM_SERVICE_SEQ : EXPENSE_SALES_SERVICE_SEQ;
    return this.execQuery(ITEM_SP, serviceSeq, tab, xml);
  }

  /** 작업시간 — DataBlock1 {ProcSeq}. DML-0 실측 → EXEC. ItemSeq(작업명)는 ExtraData 조인. */
  async queryWorks(procSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock1><ProcSeq>${escapeXml(procSeq)}</ProcSeq></DataBlock1></ROOT>`;
    return this.execQuery(WORK_SP, WORK_SERVICE_SEQ, '', xml);
  }

  /** 부대비매입 — DataBlock1 {ProcSeq}. DML-0 실측 → EXEC. CustSeq 는 ISNULL 0(원화면 동일). */
  async queryBuys(procSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock1><ProcSeq>${escapeXml(procSeq)}</ProcSeq></DataBlock1></ROOT>`;
    return this.execQuery(BUY_SP, BUY_SERVICE_SEQ, '', xml);
  }

  /**
   * 품질관리 — ★DataBlock9 {ProcSeq}. DML-0(#temp 뿐) 실측 → EXEC.
   * 행 = _TSIASCustProcItem LEFT JOIN evdm_TSIASCustProcQc — QC 미등록 품목행도 온다
   * (ProcQcSeq NULL). 기존 QC 행 판별·U/D 는 ProcQcSeq 비-NULL 행만 대상이다.
   * ⚠ ExpectedLossAmt 는 실컬럼이 아니라 품목행 TotalAmt 파생 표시(테이블에 컬럼 자체가 없음 —
   *   QcSave 도 저장하지 않는다). ⚠ QcSave 의 U/D 는 ProcSeq+ProcQcSeq+**ProcItemSeq** 3키
   *   조인이라 로드된 ProcItemSeq 를 U/D 행에 반드시 되실어야 한다(누락 시 조용한 no-op).
   */
  async queryQcs(procSeq: number): Promise<Record<string, unknown>[]> {
    const xml = `<ROOT><DataBlock9><ProcSeq>${escapeXml(procSeq)}</ProcSeq></DataBlock9></ROOT>`;
    return this.execQuery(QC_SP, QC_SERVICE_SEQ, '', xml);
  }
}
