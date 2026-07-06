// frontend/lib/bomHub.mjs
// BOMHub 호기별 조회 도메인 쿼리 — 서버 전용 (mssql 의존). 원본 화면 FrmPDGroupStructureQMergeOne_evdm(2003435).
// 클라이언트에서 필요한 상수/정규화는 bomHubCodes.mjs를 직접 import할 것.
import { execQuerySp } from './ksXml.mjs';
import { normalizeFlag, pickPbomColumns } from './bomHubCodes.mjs';

/** 사양구조 마스터 전체 (사업부문 콤보 + 사양구조 리스트 겸용, BizUnit=0=전체) */
export async function querySpecStructures(pool) {
  return execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', { BizUnit: 0, SpecSeq: 0 });
}

/** 생산계획(수주/호기) 목록 — inOutCheckYN true=출하완료제외 */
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
    DvDate: r.DvDate, // 출하완료 배너용 (exec8 Lua: DvDate != '' → 출하 완료 안내)
  }));
}

/** 자재생산BOM 메인 조회 (evdm_SPDPBOMALLQuery_WEB — 실측 13s→8s/6,725행) */
export async function queryPbom(pool, params) {
  const rows = await execQuerySp(pool, 'evdm_SPDPBOMALLQuery_WEB', {
    BizUnit: params.bizUnit,
    SpecSeq: params.specSeq,
    ModelSeq: params.modelSeq,
    SerialNo: params.serialNo,
    OrderInfoSeq: params.orderInfoSeq,
    POYn: params.poYn ? '1' : '0',
    POStatus: params.poStatus || 2000279001,
    IsStop: params.isStop ? '1' : '0',
    POchk: params.poChk ? '1' : '0',
    ProdPlanSeq: params.prodPlanSeq || 0,
  });
  return rows.map(pickPbomColumns);
}
