// frontend/lib/bomHubBuyReq.mjs
// BOMHub 일괄품의 조회 도메인 쿼리 — 서버 전용 (mssql 의존). 원본 화면 FrmPDGroupStructureBuyReq_evdm(2003497).
// /bom-hub 자매 화면 lib/bomHub.mjs와 동일 구조(SP만 buyreq 화이트리스트명). 클라이언트에서 필요한
// 상수/정규화는 bomHubBuyReqCodes.mjs를 직접 import할 것.
// 근거: docs/erp-buyreq-web/probes/screen_2003497.md §1.2(제품 SP 계약)·§1.3(집계 SP 다중행 입력).
import { execQuerySp, execQuerySpRows } from './ksXml.mjs';
import { pickBomColumns, normalizeFlag } from './bomHubBuyReqCodes.mjs';

/** 사양구조 마스터 전체 (사업부문 콤보 + 사양구조 리스트 겸용, BizUnit=0=전체) — bomHub.mjs와 동일 */
export async function querySpecStructures(pool) {
  return execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', { BizUnit: 0, SpecSeq: 0 });
}

/**
 * 제품/수주정보(SS1) 목록 — inOutCheckYN true=출하완료제외.
 * 주의(probe §1.2): 이 SP는 POStatus/POYn/IsStop/POchk를 받지 않는다 — 그 필터들은
 * queryBomAggregate가 부르는 evdm_SPDPBOMChkQuery에서만 소비된다. 시그니처를 여기에 늘리지 말 것.
 */
export async function queryOrderInfo(pool, { bizUnit, specSeq, inOutCheckYN }) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    InOutCheckYN: inOutCheckYN ? '1' : '0',
    DVStatus: 2000316001, // 전체 (화면 노출 없음 — SP 분기 실측값)
  });
  return rows.map((r) => ({
    BizUnit: r.BizUnit, SpecSeq: r.SpecSeq, SpecName: r.SpecName,
    ModelSeq: r.ModelSeq, ModelName: r.ModelName, SerialNo: r.SerialNo,
    OrderInfoSeq: r.OrderInfoSeq, ProdPlanSeq: r.ProdPlanSeq, ProdPlanNo: r.ProdPlanNo,
    InOutCheckYN: normalizeFlag(r.InOutCheckYN), Qty: r.Qty,
    SalesArea: r.SalesArea, Remark: r.Remark, CustName: r.CustName,
    SpecDate: r.SpecDate, TargetDvDate: r.TargetDvDate, // Task 6 §E — PRODUCT_COLS 수주일자/출하목표일 컬럼 공급 (SP 41-col 출력에 존재, probe §1.2)
    DvDate: r.DvDate, // 출하완료 배너용 (exec8 Lua: DvDate != '' → 출하 완료 안내)
    // 아래 13종은 화면 그리드 비표시이나 orderInfoSave(U) 전체행 전송에 필요(§4.3 화이트리스트 26종 충족).
    // EVDM_SPDSpecOrderInfoSave U-branch가 SET A.col=B.col 무조건 대입이라 미전송=NULL/공백화 → 현재값을
    // 함께 실어 편집 안 한 컬럼의 공백화를 차단한다. 전 필드 read SP 출력(EVDM_SPDSpecOrderInfoQuery §1.2)에 존재.
    OrderInfo: r.OrderInfo,
    Certi1: r.Certi1, Certi2: r.Certi2, Certi3: r.Certi3,
    FileSeq: r.FileSeq, SalesQty: r.SalesQty, MRPYN: r.MRPYN,
    Chassis: r.Chassis, Color1: r.Color1, Color2: r.Color2, Color3: r.Color3,
    OrderDvDate: r.OrderDvDate, DvSerialNo: r.DvSerialNo,
  }));
}

/**
 * 자재생산BOM(SSNew2) 집계 — 선택된 여러 호기(제품)를 한 번에 조회.
 * probe §1.3: evdm_SPDPBOMChkQuery는 #TMP_Seq에 전 행(BizUnit/SpecSeq/OrderInfoSeq)을 적재해
 * IN 필터링하고, 필터 스칼라(POYn/POStatus/IsStop/POchk)는 모든 행에 동일값을 브로드캐스트한다.
 * orders: queryOrderInfo 출력에서 사용자가 체크한 항목들 — {specSeq, modelSeq, serialNo, orderInfoSeq, prodPlanSeq}[]
 * orders가 비어있으면 SP 호출 없이 빈 배열 반환(불필요한 EXEC 방지).
 */
export async function queryBomAggregate(pool, { bizUnit, orders, poYn, poStatus, isStop, poChk }) {
  if (!orders || orders.length === 0) return [];
  const dataRows = orders.map((o) => ({
    BizUnit: bizUnit,
    SpecSeq: o.specSeq,
    ModelSeq: o.modelSeq,
    SerialNo: o.serialNo,
    OrderInfoSeq: o.orderInfoSeq,
    ProdPlanSeq: o.prodPlanSeq || 0,
    POYn: poYn ? '1' : '0',
    POStatus: poStatus || 2000279001,
    IsStop: isStop ? '1' : '0',
    POchk: poChk ? '1' : '0',
  }));
  const rows = await execQuerySpRows(pool, 'evdm_SPDPBOMChkQuery', dataRows);
  return rows.map(pickBomColumns);
}
