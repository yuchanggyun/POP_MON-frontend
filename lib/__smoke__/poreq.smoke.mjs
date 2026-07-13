// frontend/lib/__smoke__/poreq.smoke.mjs
// 구매요청입력(1125) 점프조회/단건조회 도메인 실DB 스모크 — 읽기전용, .206 EVDM 대상.
// 3 SP(evdm_SPDPBOMJumpQuery, _SPUORDPOReqQuery, _SPUORDPOReqItemQuery) 전부 probe DML-0 판정
// (docs/erp-buyreq-web/probes/screen_1125_poreq.md §1.1/§3 실테이블 DML 전수검사).
// Run: cd frontend && node lib/__smoke__/poreq.smoke.mjs
import { getPool } from '../db.mjs';
import { querySpecStructures, queryOrderInfo, queryBomAggregate } from '../bomHubBuyReq.mjs';
import { selEligible } from '../bomHubBuyReqCodes.mjs';
import { jumpQuery, queryPoReqDoc } from '../puPoReq.mjs';

const pool = await getPool();

// --- 1) buyreq 조회로 Sel-자격 후보 키 확보 -------------------------------------------------
// 사양구조 최대 3건을 순회하며 selEligible 통과 BOM 행을 탐색한다(조작 없음 — 실제 자격 판정).
// 못 찾으면 마지막으로 조회된 BOM 행(있다면) 키를 "자격 무시" 폴백으로 사용하고 그 사실을 출력한다.
const specs = await querySpecStructures(pool);
console.log('사양구조', specs.length);

let eligibleKeys = [];
let fallbackKey = null;
let triedSpecs = 0;

for (const spec of specs.slice(0, 3)) {
  triedSpecs += 1;
  const orders = await queryOrderInfo(pool, {
    bizUnit: spec.BizUnit,
    specSeq: spec.SpecSeq,
    inOutCheckYN: true,
  });
  if (orders.length === 0) continue;

  const selected = orders.slice(0, 5).map((o) => ({
    specSeq: o.SpecSeq, modelSeq: o.ModelSeq, serialNo: o.SerialNo,
    orderInfoSeq: o.OrderInfoSeq, prodPlanSeq: o.ProdPlanSeq,
  }));
  const bomRows = await queryBomAggregate(pool, {
    bizUnit: spec.BizUnit, orders: selected,
    poYn: false, poStatus: 2000279001, isStop: false, poChk: false,
  });
  console.log(`  spec[${spec.SpecSeq}] ${spec.SpecName ?? ''} 주문${orders.length} BOM행${bomRows.length}`);

  const eligible = bomRows.filter(selEligible);
  if (eligible.length > 0) {
    eligibleKeys = eligible.slice(0, 2).map((r) => ({ bomOrderSeq: r.BomOrderSeq, bomOrderSerl: r.BomOrderSerl }));
    break;
  }
  if (!fallbackKey && bomRows.length > 0) {
    fallbackKey = { bomOrderSeq: bomRows[0].BomOrderSeq, bomOrderSerl: bomRows[0].BomOrderSerl };
  }
}

let jumpKeys;
let keySource;
if (eligibleKeys.length > 0) {
  jumpKeys = eligibleKeys;
  keySource = `selEligible 통과 ${eligibleKeys.length}건 (사양구조 ${triedSpecs}개 탐색)`;
} else if (fallbackKey) {
  jumpKeys = [fallbackKey];
  keySource = `자격 행 없음 — 자격 무시 폴백 키 1건 사용 (사양구조 ${triedSpecs}개 탐색, 조작 아님)`;
} else {
  jumpKeys = [];
  keySource = `키 확보 실패 — 사양구조 ${triedSpecs}개 탐색 전부 BOM 행 0건 (jumpQuery는 빈 배열로 호출)`;
}
console.log('점프조회 키 소스:', keySource, JSON.stringify(jumpKeys));

// --- 2) jumpQuery -----------------------------------------------------------------------
const jumpRows = await jumpQuery(pool, { keys: jumpKeys });
console.log('jumpQuery 결과', jumpRows.length, '행');
if (jumpRows.length > 0) {
  const s = jumpRows[0];
  console.log('  샘플:', JSON.stringify({
    POReqSeq: s.POReqSeq, ItemNo: s.ItemNo, ItemName: s.ItemName, Qty: s.Qty, DelvDate: s.DelvDate,
  }));
}

// --- 3) queryPoReqDoc (선택 — SMOKE_POREQ_SEQ 없으면 skip, raw SELECT로 임의 조회하지 않음) ---
const smokeSeq = process.env.SMOKE_POREQ_SEQ;
if (smokeSeq) {
  const doc = await queryPoReqDoc(pool, { poReqSeq: Number(smokeSeq) });
  console.log('queryPoReqDoc 헤더', doc.header ? JSON.stringify(doc.header) : '(null)');
  console.log('queryPoReqDoc 라인', doc.items.length, '행', doc.items[0] ? JSON.stringify(doc.items[0]) : '');
} else {
  console.log('queryPoReqDoc: header SP 스모크 skip(SMOKE_POREQ_SEQ 미지정) — jumpQuery만 검증');
}

process.exit(0);
