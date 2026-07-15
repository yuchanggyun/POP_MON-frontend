// frontend/lib/__smoke__/invoice.smoke.mjs
// 거래명세서입력(2002821) 점프조회/사전통제/단건조회 도메인 실DB 스모크 — 읽기전용, .206 EVDM 대상.
// 5 SP(evdm_SPDPBOMInvoiceItemJumpQuery, _SSLCustCreditLimitCheck, _SSLItemMinPriceCheck,
//      _SSLInvoiceQuery, _SSLInvoiceItemQuery) 전부 T1 실테이블 DML 0건 판정
// (docs/erp-buyreq-web/probes/invoice_206_contract.md §5.2/§5.3/§6/§9.4 전수검사).
// Run: cd frontend && node lib/__smoke__/invoice.smoke.mjs
import { getPool } from '../db.mjs';
import { querySpecStructures, queryOrderInfo, queryBomAggregate } from '../bomHubBuyReq.mjs';
import { jumpQuery, queryInvoiceDoc, precheckCredit, precheckMinPrice, PROC_TYPE } from '../slInvoice.mjs';

const pool = await getPool();

// --- 1) buyreq 조회로 실 BOM 라인 키 확보 ---------------------------------------------------
// 사양구조 최대 3건을 순회하며 실제 BOM 행 키를 탐색한다(조작 없음). poreq.smoke.mjs와 동일 패턴.
const specs = await querySpecStructures(pool);
console.log('사양구조', specs.length);

let jumpKeys = [];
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

  if (bomRows.length > 0) {
    jumpKeys = bomRows.slice(0, 2).map((r) => ({ bomOrderSeq: r.BomOrderSeq, bomOrderSerl: r.BomOrderSerl }));
    break;
  }
}
console.log(
  jumpKeys.length > 0
    ? `점프조회 키 ${jumpKeys.length}건 확보 (사양구조 ${triedSpecs}개 탐색): ${JSON.stringify(jumpKeys)}`
    : `키 확보 실패 — 사양구조 ${triedSpecs}개 탐색 전부 BOM 행 0건 (jumpQuery는 빈 배열로 호출)`,
);

// --- 2) jumpQuery -------------------------------------------------------------------------
const jumpRows = await jumpQuery(pool, { keys: jumpKeys });
console.log('jumpQuery 결과', jumpRows.length, '행');
if (jumpRows.length > 0) {
  const s = jumpRows[0];
  // ⚠ Spec은 §6.1 실측상 최종 SELECT에 2회 등장(dup-column) → mssql이 배열로 줄 수 있다.
  //   pickJumpColumns의 collapseDup이 스칼라로 접었는지 실측 확인한다.
  console.log('  샘플:', JSON.stringify({
    BomOrderSeq: s.BomOrderSeq, BomOrderSerl: s.BomOrderSerl,
    ItemNo: s.ItemNo, ItemName: s.ItemName, Qty: s.Qty, Price: s.Price, Spec: s.Spec,
    VATRate: s.VATRate, CurAmt: s.CurAmt, WHSeq: s.WHSeq,
  }));
  console.log('  dup-column 점검 — Array?:', JSON.stringify({
    Spec: Array.isArray(s.Spec), ItemNo: Array.isArray(s.ItemNo),
    Qty: Array.isArray(s.Qty), Price: Array.isArray(s.Price),
  }));
}

// --- 3) precheckCredit (여신한도) — 읽기전용 -------------------------------------------------
// 점프 행에서 얻은 BizUnit + 합계로 구성한다. 헤더가 없으므로(신규 입력 전 단계) CustSeq/CurrSeq는
// 점프 행에 없어 미지정 → SP의 판정 거동을 실측하는 것이 목적(조작 없이 있는 값만 전달).
const totalAmt = jumpRows.reduce((sum, r) => sum + Number(r.CurAmtTotal ?? 0), 0);
const fakeHeader = {
  BizUnit: jumpRows[0]?.BizUnit,
  InvoiceDate: new Date().toISOString().slice(0, 10).replaceAll('-', ''), // YYYYMMDD (§1.1 NCHAR(8))
  CustSeq: undefined, // 점프 payload에 없음 — 실제 화면은 헤더 입력에서 공급
  CurrSeq: undefined,
  InvoiceSeq: undefined, // 미채번 신규 → SourceSeq=0으로 내려감
};
const credit = await precheckCredit(pool, { header: fakeHeader, totalAmt });
console.log('precheckCredit:', JSON.stringify({
  procType: credit.procType,
  procTypeName: Object.entries(PROC_TYPE).find(([, v]) => v === credit.procType)?.[0] ?? '(미지/없음)',
  isOverCredit: credit.isOverCredit,
  rowCount: credit.rows.length,
}));
console.log('  rows[0]:', credit.rows[0] ? JSON.stringify(credit.rows[0]) : '(행 없음)');
console.log('  fakeHeader 원본 불변 확인:', JSON.stringify(fakeHeader));

// --- 4) precheckMinPrice (최저단가) — 읽기전용 -----------------------------------------------
const minPrice = await precheckMinPrice(pool, {
  items: jumpRows,
  currSeq: undefined, // 헤더 통화 — 스모크엔 헤더가 없음
  sourceSeq: 0,
});
console.log('precheckMinPrice:', JSON.stringify({
  procType: minPrice.procType,
  procTypeName: Object.entries(PROC_TYPE).find(([, v]) => v === minPrice.procType)?.[0] ?? '(미지/없음)',
  isMinPrice: minPrice.isMinPrice,
  rowCount: minPrice.rows.length,
  inputRows: jumpRows.length,
}));
console.log('  rows[0]:', minPrice.rows[0] ? JSON.stringify(minPrice.rows[0]) : '(행 없음)');

// --- 5) queryInvoiceDoc (선택 — SMOKE_INVOICE_SEQ 없으면 skip) --------------------------------
// 화이트리스트 원칙상 raw SELECT로 임의 InvoiceSeq를 찾지 않는다(SP 화이트리스트 밖 쿼리 금지).
const smokeSeq = process.env.SMOKE_INVOICE_SEQ;
if (smokeSeq) {
  const doc = await queryInvoiceDoc(pool, { invoiceSeq: Number(smokeSeq) });
  console.log('queryInvoiceDoc 헤더', doc.header ? JSON.stringify(doc.header) : '(null)');
  console.log('queryInvoiceDoc 라인', doc.items.length, '행', doc.items[0] ? JSON.stringify(doc.items[0]) : '');
} else {
  console.log('queryInvoiceDoc: skip(시퀀스 미지정 — SMOKE_INVOICE_SEQ env 필요). 화이트리스트 원칙상 raw SELECT로 임의 조회하지 않음.');
}

process.exit(0);
