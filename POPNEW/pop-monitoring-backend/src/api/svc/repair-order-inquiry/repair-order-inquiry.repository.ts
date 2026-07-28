import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { escapeXml } from '../../../common/utils/xml.util';

/**
 * 조회조건 — evdm_SSIASCustWorkOrderListQuery의 OPENXML(/ROOT/DataBlock1) 필드 그대로.
 * SP 소스 실측(2026-07-24, .206:14233/evdm sys.sql_modules): 실테이블 쓰기 없음(SELECT 전용) → EXEC 직결(B-1) 안전.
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

/** PgmSeq 2002633 (FrmSIASCustRepairList_evdm) / Svc=2000224,Meth=1 "조회" */
const PGM_SEQ = 2002633;
const SERVICE_SEQ = 2000224;

/**
 * FIX2(svcw-query-fix-brief.md 근본원인#2) — evdm_SSIASCustWorkOrderListQuery는 SP 자체가
 * 90~100초대로 느리다(_fnAdmEmpOrd 행별 상관서브쿼리 7개). 풀 전역 요청 타임아웃
 * (MSSQL_REQUEST_TIMEOUT, 기본 30s)에 걸려 mssql ETIMEOUT → 500이 발생했다(백엔드 로그 확정).
 *
 * ⚠[2026-07-28 실DB 재현으로 정정] 처음엔 애플리케이션 레이어 Promise.race 기반 요청별 상한
 * (S-08 sp-timeout.util)으로 "30s보다 길게" 늘릴 수 있다고 가정했으나 **틀렸다** — tedious가
 * 자신의 내부 타이머(connection.config.options.requestTimeout, 커넥션 생성 시 고정)로 먼저
 * ETIMEOUT을 던진다(30024ms에서 절단 실측, tedious/lib/connection.js:1290,1314).
 * Promise.race는 그 값보다 **짧게 앞당기는 용도로만** 유효하고 **늘리는 방향으로는 무력**하다.
 * tedious 자체는 요청별 `request.timeout` 오버라이드를 지원하지만(connection.js:1290)
 * mssql 패키지가 이를 외부로 노출하지 않는다(node_modules/mssql/lib/tedious/request.js·
 * base/request.js 실측 — `.timeout` 패스스루 0건).
 *
 * → 유일한 안전한 우회: 이 SP 전용의 **격리된 별도 커넥션 풀**(MssqlService.requestWithTimeout)에
 * 더 긴 requestTimeout을 주는 것. 공용 풀(다른 모든 화면이 쓰는 MSSQL_REQUEST_TIMEOUT=30s)은
 * 전혀 건드리지 않는다. ⚠90~100s는 여전히 나쁜 UX — SP 자체 최적화가 후속 필요.
 */
export const REPAIR_ORDER_INQUIRY_TIMEOUT_MS = Number(
  process.env.SVC_REPAIR_ORDER_INQUIRY_TIMEOUT_MS ?? 120_000,
);

@Injectable()
export class SvcRepairOrderInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}

  async query(filter: RepairOrderInquiryFilter): Promise<RepairOrderRow[]> {
    const xml =
      `<ROOT><DataBlock1>` +
      `<FrDate>${escapeXml(filter.frDate)}</FrDate>` +
      `<ToDate>${escapeXml(filter.toDate)}</ToDate>` +
      `<CustSeq>${escapeXml(filter.custSeq)}</CustSeq>` +
      `<ItemNo>${escapeXml(filter.itemNo)}</ItemNo>` +
      `<RecvNo>${escapeXml(filter.recvNo)}</RecvNo>` +
      `<BizUnit>${escapeXml(filter.bizUnit)}</BizUnit>` +
      `<WorkOrderDateFr>${escapeXml(filter.workOrderDateFr)}</WorkOrderDateFr>` +
      `<WorkOrderDateTo>${escapeXml(filter.workOrderDateTo)}</WorkOrderDateTo>` +
      `<ChargeType>${escapeXml(filter.chargeType)}</ChargeType>` +
      `<ItemSeq>${escapeXml(filter.itemSeq)}</ItemSeq>` +
      `<CostType>${escapeXml(filter.costType)}</CostType>` +
      `<LotNo>${escapeXml(filter.lotNo)}</LotNo>` +
      `</DataBlock1></ROOT>`;

    const request = (
      await this.mssql.requestWithTimeout(REPAIR_ORDER_INQUIRY_TIMEOUT_MS)
    )
      .input('xmlDocument', sql.NVarChar(sql.MAX), xml)
      .input('xmlFlags', sql.Int, 0)
      .input('ServiceSeq', sql.Int, SERVICE_SEQ)
      .input('WorkingTag', sql.NVarChar(10), '')
      .input('CompanySeq', sql.Int, 1)
      .input('LanguageSeq', sql.Int, 1)
      .input('UserSeq', sql.Int, filter.userSeq)
      .input('PgmSeq', sql.Int, PGM_SEQ);

    const rs = await request.execute('evdm_SSIASCustWorkOrderListQuery');

    const rows = (rs.recordset ?? []) as RepairOrderRow[];
    // IsFinish는 nchar(2) 고정폭 — trim 없이 넘기면 프론트 zod string 검증에서
    // 후행 공백 불일치가 생길 수 있어 여기서 trim 처리.
    return rows.map((r) => ({ ...r, IsFinish: (r.IsFinish ?? '').trim() }));
  }
}
