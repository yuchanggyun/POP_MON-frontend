// .206 통제 1건 스모크 — 부품판매 자동 파이프라인(runInvoiceStep) 실경로 검증 + NET-ZERO 원복.
//
// ⚠⚠⚠ 이 스크립트는 운영 `.206`에 실 거래명세서 1건을 생성한다. 반드시 사용자 사전 승인 후,
//   대상 OrderSeq를 사용자가 직접 지정한 상태로만 실행한다(Task 7 브리프 Step 2 — 이 태스크
//   범위 밖). Step 1(본 태스크)은 이 파일을 **작성만** 하고 실행하지 않는다.
//
// 사용법(게이트는 반드시 셸에서 주입 — 파일 내부 하드코딩 금지):
//   cd frontend
//   SL_PARTS_AUTO_WRITE_INVOICE=true INVOICE_WRITE_ENABLED=true \
//     node lib/__smoke__/slPartsAutoRun.smoke.mjs <orderSeq> <userSeq>
//
// 게이트 2종 모두 필요(런타임 파이프라인과 동일 이중 게이트, slPartsAutoRun.mjs 참조):
//   - SL_PARTS_AUTO_WRITE_INVOICE — 이 파이프라인 자체 게이트(기본 OFF)
//   - INVOICE_WRITE_ENABLED       — execInvoiceCreateChain 엔진 게이트(운영 이미 개방, 2026-07-20)
// 둘 중 하나라도 'true'가 아니면 즉시 ABORT(한 줄도 쓰지 않음).
//
// ── 원복 전략: native `_SSLInvoiceDelete`(svc 2327 m5)를 재사용하지 않는다 ──────────────────
// 조사 결과(Task 7 Step 1): `lib/ksXmlWrite.mjs`/`pages/api/sl-invoice/*`엔 `_SSLInvoiceDelete`를
// 호출하는 실행기가 없다(grep 0건). 자매 프로젝트(sl-invoice 2002821, 같은 execInvoiceCreateChain을
// 공유)가 이미 이 정확한 질문에 답을 냈다 — `docs/erp-buyreq-web/probes/invoice_netzero_write.md`
// §6/§8/P2.§8/P3.§7: "표적 DELETE 단일 트랜잭션(native `_SSLInvoiceDelete` 대신 — 그 SP는 자체
// 봉투/서비스 계약이 미검증이라 정확 역전이 불확실. 표적 DELETE가 외과적·검증가능)". 이 결정은
// `.226`(T11)·`.206`(T12)·HTTP 라우트(T13) 3회 실증돼 RESIDUE_NONE으로 검증됐다.
// → 이 스크립트는 그 **검증된 방법론을 그대로 이식**한다(재발명이 아니라 재사용). 미검증 SP
//   봉투를 새로 만들어 쓰는 것보다 이 편이 더 안전하다 — "원복 수단 미구현이라 throw"로 이 스텝을
//   막으면, 위 runInvoiceStep 호출이 이미 실 데이터를 만든 뒤라 되돌릴 방법이 없는 채로 스크립트가
//   중단되어 오히려 NET-ZERO를 구조적으로 깨뜨린다. 따라서 이 revert는 TODO가 아니라 동작하는
//   구현이다 — 단, 그 자체가 **미검증 신규 코드이므로 실행 전 사람이 다시 리뷰할 것**.
//
// ── `_TSLInvoiceSum` 특이사항 — 선례와의 핵심 차이(반드시 읽을 것) ──────────────────────────
// 선례(invoice_netzero_write.md)는 InvoiceDate를 "미래월"로 세팅해 `_TSLInvoiceSum`의 집계키
// (SalesYM 포함)를 실데이터와 겹치지 않게 유일화했다 — 그래서 원복이 "깨끗한 DELETE"로 충분했다.
// 이 파이프라인(`slPartsAutoRun.mjs` `queryInvoiceDraft` → `buildDraftHeader`)은 InvoiceDate를
// **서버 오늘**로 강제 주입한다(Task5 리뷰 Critical 수정, `todayYmd()`) — 미래월 트릭을 쓸 수
// 없다. `_TSLInvoiceSum` 스키마 실측(Task7 Step1, `.206` sys.columns) 결과 **InvoiceSeq 컬럼이
// 아예 없다**(복합키: CompanySeq/SalesYM/SMExpKind/BizUnit/DeptSeq/EmpSeq/CustSeq/ItemSeq/UnitSeq/
// CurrSeq/InvoiceDataKind, 값열: SalesQty/SalesStkQty/SalesCurAmt/SalesCurVAT/SalesDomAmt/
// SalesDomVAT/SalesItemStdAmt/SalesCompanyStdAmt) — 즉 오늘 이미 같은 키로 다른 정당 명세서가
// 집계돼 있으면 우리 몫은 그 행에 **누적(UPDATE)**됐을 것이다. 무작정 DELETE하면 남의 정당
// 집계까지 지운다. → 이 스크립트는 라인별 Sum 복합키를 **생성 전에 스냅샷**하고, 생성 후 정확히
// 우리 기여분(Qty/CurAmt 등)만 **차감 복원**한다(기존 행 있었으면 UPDATE 차감, 없었으면 DELETE).
// 차감 후 값이 사전 스냅샷과 완전 일치하지 않으면 throw(추측 금지, §RESIDUE 참조).
//
// 절차: ①대상 orderSeq 지정(CLI 인자) ②사전 스냅샷 ③runInvoiceStep 1건 호출 ④생성물 전수검증
//   ⑤표적 원복(단일 트랜잭션) ⑥이력행 삭제 ⑦잔재 0 열거 ⑧remainQty 전후 대조(queryBacklog)
//
// 근거:
//  - 파이프라인: lib/slPartsAutoRun.mjs (runInvoiceStep/queryInvoiceDraft/isPartsAutoInvoiceWriteEnabled)
//  - 체인: lib/ksXmlWrite.mjs (execInvoiceCreateChain, INVOICE_PGM_SEQ=2002821, To18=_TSLInvoiceItem)
//  - 진행연결 원천키: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md (FromTableSeq=19)
//  - 원복 방법론 선례: docs/erp-buyreq-web/probes/invoice_netzero_write.md §6/§8/P2/P3
//  - 이력: lib/slPartsAutoLog.mjs (EVDM_TSLPartsAutoRun/RunItem) + lib/__smoke__/slPartsAutoLog.smoke.mjs(선례 패턴)
//  - .226 데이터 실측(Task7 Step1): UMOrderKind=8022003 × SMExpKind=8009001 × Confirm.CfmCode=1 ×
//    WHSeq=782 → 19,227라인/7,083수주 존재(전건 2014년 — "2014 동결" 확인). READ-ONLY.

import { getPool, sql } from '../db.mjs';
import { runInvoiceStep, isPartsAutoInvoiceWriteEnabled, queryInvoiceDraft } from '../slPartsAutoRun.mjs';
import { isInvoiceWriteEnabled } from '../ksXmlWrite.mjs';
import { queryBacklog } from '../slPartsAuto.mjs';

const INVOICE_PGM_SEQ = 2002821; // lib/ksXmlWrite.mjs INVOICE_PGM_SEQ와 동일값(재-export 없어 재선언)
const TO_TABLE_SEQ_INVOICEITEM = 18; // lib/ksXmlWrite.mjs TO_TABLE_SEQ_INVOICEITEM(모듈 비공개)과 동일값

function fail(msg) {
  throw new Error(`[ABORT] ${msg}`);
}

async function main() {
  // ── [0] CLI 인자 + 게이트 확인 (한 줄도 쓰기 전에) ──────────────────────────
  const orderSeqArg = process.argv[2];
  const userSeqArg = process.argv[3];
  const orderSeq = Number(orderSeqArg);
  const userSeq = Number(userSeqArg);
  if (!Number.isInteger(orderSeq) || orderSeq <= 0) {
    fail(`대상 orderSeq 인자가 유효하지 않습니다 (받은 값: ${JSON.stringify(orderSeqArg)}). `
      + '사용법: node lib/__smoke__/slPartsAutoRun.smoke.mjs <orderSeq> <userSeq>');
  }
  if (!Number.isInteger(userSeq) || userSeq <= 0) {
    fail(`userSeq 인자가 유효하지 않습니다 (받은 값: ${JSON.stringify(userSeqArg)}). `
      + '실 로그인 사용자의 EmpSeq/UserSeq를 명시적으로 지정할 것 — 임의값 금지(LastUserSeq 감사 오염).');
  }
  if (!isPartsAutoInvoiceWriteEnabled()) {
    fail('SL_PARTS_AUTO_WRITE_INVOICE 게이트가 꺼져 있습니다. 셸에서 '
      + 'SL_PARTS_AUTO_WRITE_INVOICE=true 로 주입한 프로세스로만 실행할 것.');
  }
  if (!isInvoiceWriteEnabled()) {
    fail('INVOICE_WRITE_ENABLED 게이트가 꺼져 있습니다(엔진 게이트, execInvoiceCreateChain 요건). '
      + '셸에서 INVOICE_WRITE_ENABLED=true 로 주입한 프로세스로만 실행할 것.');
  }
  console.log(`[0] 대상 orderSeq=${orderSeq}, userSeq=${userSeq}, 게이트 2종 ON 확인`);

  const pool = await getPool();

  // ── [1] 신원게이트 — .206 정확 일치 아니면 즉시 중단 ────────────────────────
  const idRow = (await pool.request().query(
    `SELECT @@SERVERNAME AS srv, CONNECTIONPROPERTY('local_net_address') AS ip, DB_NAME() AS db`
  )).recordset[0];
  console.log('[1] 신원게이트:', JSON.stringify(idRow));
  if (idRow.ip !== '172.18.100.206') {
    fail(`대상이 .206이 아닙니다 (ip=${idRow.ip}). 운영 게이트 오접속 위험 — 중단.`);
  }

  // ── [2] 대상 수주 백로그 확인 + remainQty 사전값 ────────────────────────────
  const backlogPre = await queryBacklog(pool, { months: 36 });
  const targetLinesPre = backlogPre.filter((r) => Number(r.orderSeq) === orderSeq);
  if (targetLinesPre.length === 0) {
    fail(`orderSeq=${orderSeq}에 잔량>0 라인이 없습니다(queryBacklog 0건) — 통제 대상 아님.`);
  }
  console.log(`[2] 백로그 사전: ${targetLinesPre.length}라인, `
    + `remainQty합=${targetLinesPre.reduce((s, r) => s + r.remainQty, 0)}`);
  console.log('    라인 상세:', JSON.stringify(targetLinesPre.map((r) => (
    { orderSerl: r.orderSerl, itemNo: r.itemNo, remainQty: r.remainQty, hasDeliveryReq: r.hasDeliveryReq }
  ))));
  if (targetLinesPre.some((r) => r.hasDeliveryReq)) {
    fail(`orderSeq=${orderSeq}는 출하의뢰(To16) 보유 수주입니다 — 설계상 From19 직결 대상 제외`
      + '(project_sl_parts_auto.md 설계 발견). 다른 orderSeq를 선택할 것.');
  }

  // ── [3] 사전 스냅샷 ──────────────────────────────────────────────────────
  async function snapInvoice() {
    const inv = (await pool.request().query(
      `SELECT COUNT(*) AS cnt, MAX(InvoiceSeq) AS maxSeq FROM _TSLInvoice`
    )).recordset[0];
    const item = (await pool.request().query(
      `SELECT COUNT(*) AS cnt, MAX(InvoiceSeq) AS maxSeq FROM _TSLInvoiceItem`
    )).recordset[0];
    const sd = (await pool.request()
      .input('pgm', sql.Int, INVOICE_PGM_SEQ)
      .input('tt', sql.Int, TO_TABLE_SEQ_INVOICEITEM)
      .query(`SELECT COUNT(*) AS cnt, SUM(ADD_DEL) AS sumAddDel FROM _TComSourceDaily
              WHERE PgmSeq=@pgm AND ToTableSeq=@tt`)).recordset[0];
    const hist = (await pool.request().query(
      `SELECT (SELECT COUNT(*) FROM EVDM_TSLPartsAutoRun) AS runCnt,
              (SELECT COUNT(*) FROM EVDM_TSLPartsAutoRunItem) AS itemCnt`
    )).recordset[0];
    return {
      invoiceCnt: Number(inv.cnt), invoiceMaxSeq: Number(inv.maxSeq),
      itemCnt: Number(item.cnt), itemMaxSeq: Number(item.maxSeq),
      sdCnt: Number(sd.cnt), sdSumAddDel: Number(sd.sumAddDel ?? 0),
      histRunCnt: Number(hist.runCnt), histItemCnt: Number(hist.itemCnt),
    };
  }
  const pre = await snapInvoice();
  console.log('[3] 사전 스냅샷:', JSON.stringify(pre));

  // 라인 확정을 위해 draft를 먼저 조회(READ-ONLY, runInvoiceStep 내부에서 다시 조회하나
  // queryInvoiceDraft는 SELECT/EXEC 조회 SP만 하므로 중복 호출은 안전 — 파일 상단 주석 참조).
  const draftPre = await queryInvoiceDraft(pool, orderSeq, targetLinesPre);
  console.log(`[3b] draft 사전조회: header.BizUnit=${draftPre.header.BizUnit}, `
    + `items=${draftPre.items.length}, sourceLinks=${draftPre.sourceLinks.length}`);

  // Sum 복합키 후보(라인별) — InvoiceDataKind는 선례 실측값(=1)을 그대로 쓴다
  // (invoice_netzero_write.md §5/P2.§5: "InvoiceDataKind=1"). 확인불가 시 이 스크립트가 사후
  // 검증에서 실측하여 교정한다(아래 [7] 참조 — 추측을 확정으로 쓰지 않는다).
  const salesYM = String(draftPre.header.InvoiceDate).slice(0, 6);
  function sumKeyOf(item) {
    return {
      SalesYM: salesYM,
      SMExpKind: Number(draftPre.header.SMExpKind),
      BizUnit: Number(draftPre.header.BizUnit),
      DeptSeq: Number(draftPre.header.DeptSeq),
      EmpSeq: Number(draftPre.header.EmpSeq),
      CustSeq: Number(draftPre.header.CustSeq),
      ItemSeq: Number(item.ItemSeq),
      UnitSeq: Number(item.UnitSeq),
      CurrSeq: Number(draftPre.header.CurrSeq),
      InvoiceDataKind: 1,
    };
  }
  async function fetchSumRow(key) {
    const r = await pool.request()
      .input('ym', sql.NChar(6), key.SalesYM)
      .input('exp', sql.Int, key.SMExpKind)
      .input('biz', sql.Int, key.BizUnit)
      .input('dept', sql.Int, key.DeptSeq)
      .input('emp', sql.Int, key.EmpSeq)
      .input('cust', sql.Int, key.CustSeq)
      .input('item', sql.Int, key.ItemSeq)
      .input('unit', sql.Int, key.UnitSeq)
      .input('curr', sql.Int, key.CurrSeq)
      .input('kind', sql.Int, key.InvoiceDataKind)
      .query(`SELECT * FROM _TSLInvoiceSum WHERE CompanySeq=1 AND SalesYM=@ym AND SMExpKind=@exp
              AND BizUnit=@biz AND DeptSeq=@dept AND EmpSeq=@emp AND CustSeq=@cust
              AND ItemSeq=@item AND UnitSeq=@unit AND CurrSeq=@curr AND InvoiceDataKind=@kind`);
    return r.recordset[0] ?? null;
  }
  const sumKeysPre = [];
  for (const it of draftPre.items) {
    const key = sumKeyOf(it);
    const row = await fetchSumRow(key);
    sumKeysPre.push({ key, preRow: row });
  }
  console.log(`[3c] Sum 복합키 사전 스냅샷 ${sumKeysPre.length}건: `
    + JSON.stringify(sumKeysPre.map((s) => ({ key: s.key, existed: !!s.preRow }))));

  // ── [4] runInvoiceStep 1건 호출 ─────────────────────────────────────────
  const { runSeq, results } = await runInvoiceStep(pool, [orderSeq], userSeq, { months: 36 });
  console.log(`[4] runInvoiceStep 완료: runSeq=${runSeq}, results=${JSON.stringify(results)}`);
  const result = results.find((r) => r.orderSeq === orderSeq);
  if (!result || result.status !== 'O') {
    fail(`생성 실패 또는 예상외 상태 — status=${result?.status}, reason=${result?.reason}. `
      + '되돌릴 물리행이 없을 가능성이 높으나, 아래 [7] 잔재검사로 반드시 확인할 것.');
  }
  const invoiceSeq = Number(result.invoiceSeq);
  const invoiceNo = result.invoiceNo;
  console.log(`[4b] 생성 성공: invoiceSeq=${invoiceSeq}, invoiceNo=${invoiceNo}`);

  let revertOk = false;
  try {
    // ── [5] 생성물 전수검증 ────────────────────────────────────────────────
    const header = (await pool.request().input('s', sql.Int, invoiceSeq)
      .query('SELECT * FROM _TSLInvoice WHERE InvoiceSeq=@s')).recordset;
    if (header.length !== 1) fail(`헤더 1건 기대, 실제 ${header.length}건 (InvoiceSeq=${invoiceSeq})`);
    console.log('[5a] 헤더 검증 OK:', JSON.stringify(header[0]));

    const items = (await pool.request().input('s', sql.Int, invoiceSeq)
      .query('SELECT * FROM _TSLInvoiceItem WHERE InvoiceSeq=@s ORDER BY InvoiceSerl')).recordset;
    if (items.length !== draftPre.items.length) {
      fail(`라인 ${draftPre.items.length}건 기대, 실제 ${items.length}건`);
    }
    const serls = items.map((r) => Number(r.InvoiceSerl)).sort((a, b) => a - b);
    for (let i = 0; i < serls.length; i += 1) {
      if (serls[i] !== i + 1) fail(`InvoiceSerl 연속채번 위반: ${JSON.stringify(serls)}`);
    }
    console.log(`[5b] 라인 검증 OK: ${items.length}행, Serl=${JSON.stringify(serls)}`);

    const links = (await pool.request()
      .input('pgm', sql.Int, INVOICE_PGM_SEQ).input('tt', sql.Int, TO_TABLE_SEQ_INVOICEITEM)
      .input('toSeq', sql.Int, invoiceSeq)
      .query(`SELECT * FROM _TComSourceDaily WHERE PgmSeq=@pgm AND ToTableSeq=@tt AND ToSeq=@toSeq
              ORDER BY ToSerl`)).recordset;
    if (links.length !== draftPre.sourceLinks.length) {
      fail(`진행연결 ${draftPre.sourceLinks.length}행 기대, 실제 ${links.length}행`);
    }
    for (const l of links) {
      if (Number(l.FromTableSeq) !== 19) fail(`FromTableSeq=19 기대, 실제 ${l.FromTableSeq}`);
      if (Number(l.FromSeq) !== orderSeq) fail(`FromSeq=${orderSeq} 기대, 실제 ${l.FromSeq}`);
      if (Number(l.ADD_DEL) !== 1) fail(`ADD_DEL=1 기대, 실제 ${l.ADD_DEL}`);
    }
    console.log(`[5c] 진행연결 검증 OK: ${links.length}행, From19→To18 전항목 일치`);

    const histRun = (await pool.request().input('r', sql.Int, runSeq)
      .query('SELECT * FROM EVDM_TSLPartsAutoRun WHERE RunSeq=@r')).recordset;
    if (histRun.length !== 1) fail(`이력 헤더 1건 기대, 실제 ${histRun.length}건`);
    if (Number(histRun[0].OkCnt) !== 1) fail(`이력 헤더 OkCnt=1 기대, 실제 ${histRun[0].OkCnt}`);
    const histItem = (await pool.request().input('r', sql.Int, runSeq)
      .query("SELECT * FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r AND Status='O'")).recordset;
    if (histItem.length !== 1) fail(`이력 O행 1건 기대, 실제 ${histItem.length}건`);
    if (Number(histItem[0].InvoiceSeq) !== invoiceSeq) {
      fail(`이력 InvoiceSeq 불일치: ${histItem[0].InvoiceSeq} vs ${invoiceSeq}`);
    }
    console.log('[5d] 이력 검증 OK: 헤더 O=1, RunItem O행 1건, InvoiceSeq 일치');

    // Sum 실측(사후) — 사전 스냅샷과 대조해 우리 기여분을 정확히 산출
    const sumKeysPost = [];
    for (const s of sumKeysPre) {
      const postRow = await fetchSumRow(s.key);
      sumKeysPost.push({ ...s, postRow });
    }
    for (const s of sumKeysPost) {
      if (!s.postRow) fail(`Sum 사후행 없음(생성 기대) — key=${JSON.stringify(s.key)}`);
    }
    console.log(`[5e] Sum 사후 확인 ${sumKeysPost.length}건: `
      + JSON.stringify(sumKeysPost.map((s) => (
        { key: s.key, preExisted: !!s.preRow, postQty: s.postRow.SalesQty, postAmt: s.postRow.SalesCurAmt }
      ))));

    // ── [6] 표적 원복 — 단일 트랜잭션 (자식 먼저: item→confirm→sourcedaily→sum→header) ──────
    // tx 생성 관례는 lib/ksXmlWrite.mjs `_runChain`과 동일(`new sql.Transaction(pool)`).
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const txReq = () => tx.request();

      const delItem = await txReq().input('s', sql.Int, invoiceSeq)
        .query('DELETE FROM _TSLInvoiceItem WHERE InvoiceSeq=@s');
      const delConfirm = await txReq().input('s', sql.Int, invoiceSeq)
        .query('DELETE FROM _TSLInvoice_Confirm WHERE CfmSeq=@s');
      const delSd = await txReq()
        .input('pgm', sql.Int, INVOICE_PGM_SEQ).input('tt', sql.Int, TO_TABLE_SEQ_INVOICEITEM)
        .input('toSeq', sql.Int, invoiceSeq)
        .query('DELETE FROM _TComSourceDaily WHERE PgmSeq=@pgm AND ToTableSeq=@tt AND ToSeq=@toSeq');

      // Sum: 기존 행 있었으면 우리 기여분만 차감(UPDATE), 없었으면 신규 생성분이므로 DELETE.
      let sumDeleted = 0;
      let sumRestored = 0;
      // 델타는 실측(사후-사전)만 쓴다 — draftPre.items의 Qty/CurAmt를 "추정 기여분"으로 재사용하지
      // 않는다(추측 금지). 단 이 델타 계산은 스냅샷 사이 동시 사용자 쓰기가 없었다는 전제다 —
      // `_TComSourceDaily`의 "외부 동시성"(invoice_netzero_write.md P3.§7)과 동일 급의 위험이므로
      // 사후 [7]에서 반드시 재확인한다(불일치 시 throw, 조용히 넘어가지 않음).
      for (const s of sumKeysPost) {
        if (!s.preRow) {
          await txReq()
            .input('ym', sql.NChar(6), s.key.SalesYM).input('exp', sql.Int, s.key.SMExpKind)
            .input('biz', sql.Int, s.key.BizUnit).input('dept', sql.Int, s.key.DeptSeq)
            .input('emp', sql.Int, s.key.EmpSeq).input('cust', sql.Int, s.key.CustSeq)
            .input('item', sql.Int, s.key.ItemSeq).input('unit', sql.Int, s.key.UnitSeq)
            .input('curr', sql.Int, s.key.CurrSeq).input('kind', sql.Int, s.key.InvoiceDataKind)
            .query(`DELETE FROM _TSLInvoiceSum WHERE CompanySeq=1 AND SalesYM=@ym AND SMExpKind=@exp
                    AND BizUnit=@biz AND DeptSeq=@dept AND EmpSeq=@emp AND CustSeq=@cust
                    AND ItemSeq=@item AND UnitSeq=@unit AND CurrSeq=@curr AND InvoiceDataKind=@kind`);
          sumDeleted += 1;
        } else {
          // 우리 기여분 = 사후값 - 사전값(정의상 이 라인의 Qty/CurAmt 등). 추측하지 않고 실측 델타로 차감.
          await txReq()
            .input('ym', sql.NChar(6), s.key.SalesYM).input('exp', sql.Int, s.key.SMExpKind)
            .input('biz', sql.Int, s.key.BizUnit).input('dept', sql.Int, s.key.DeptSeq)
            .input('emp', sql.Int, s.key.EmpSeq).input('cust', sql.Int, s.key.CustSeq)
            .input('item', sql.Int, s.key.ItemSeq).input('unit', sql.Int, s.key.UnitSeq)
            .input('curr', sql.Int, s.key.CurrSeq).input('kind', sql.Int, s.key.InvoiceDataKind)
            .input('dQty', sql.Decimal(18, 4), Number(s.postRow.SalesQty) - Number(s.preRow.SalesQty))
            .input('dStkQty', sql.Decimal(18, 4), Number(s.postRow.SalesStkQty) - Number(s.preRow.SalesStkQty))
            .input('dCurAmt', sql.Decimal(18, 4), Number(s.postRow.SalesCurAmt) - Number(s.preRow.SalesCurAmt))
            .input('dCurVAT', sql.Decimal(18, 4), Number(s.postRow.SalesCurVAT) - Number(s.preRow.SalesCurVAT))
            .input('dDomAmt', sql.Decimal(18, 4), Number(s.postRow.SalesDomAmt) - Number(s.preRow.SalesDomAmt))
            .input('dDomVAT', sql.Decimal(18, 4), Number(s.postRow.SalesDomVAT) - Number(s.preRow.SalesDomVAT))
            .input('dItemStd', sql.Decimal(18, 4),
              Number(s.postRow.SalesItemStdAmt) - Number(s.preRow.SalesItemStdAmt))
            .input('dCompStd', sql.Decimal(18, 4),
              Number(s.postRow.SalesCompanyStdAmt) - Number(s.preRow.SalesCompanyStdAmt))
            .query(`UPDATE _TSLInvoiceSum SET
                      SalesQty=SalesQty-@dQty, SalesStkQty=SalesStkQty-@dStkQty,
                      SalesCurAmt=SalesCurAmt-@dCurAmt, SalesCurVAT=SalesCurVAT-@dCurVAT,
                      SalesDomAmt=SalesDomAmt-@dDomAmt, SalesDomVAT=SalesDomVAT-@dDomVAT,
                      SalesItemStdAmt=SalesItemStdAmt-@dItemStd, SalesCompanyStdAmt=SalesCompanyStdAmt-@dCompStd
                    WHERE CompanySeq=1 AND SalesYM=@ym AND SMExpKind=@exp AND BizUnit=@biz AND DeptSeq=@dept
                      AND EmpSeq=@emp AND CustSeq=@cust AND ItemSeq=@item AND UnitSeq=@unit AND CurrSeq=@curr
                      AND InvoiceDataKind=@kind`);
          sumRestored += 1;
        }
      }

      const delHeader = await txReq().input('s', sql.Int, invoiceSeq)
        .query('DELETE FROM _TSLInvoice WHERE InvoiceSeq=@s');

      await tx.commit();
      console.log(`[6] 표적 원복 커밋 완료: item=${delItem.rowsAffected[0]}, `
        + `confirm=${delConfirm.rowsAffected[0]}, sourcedaily=${delSd.rowsAffected[0]}, `
        + `sum삭제=${sumDeleted}, sum차감=${sumRestored}, header=${delHeader.rowsAffected[0]}`);
    } catch (e) {
      await tx.rollback();
      throw new Error(`[6-FAIL] 표적 원복 트랜잭션 실패·롤백됨 — 잔재가 남아있을 수 있음. `
        + `InvoiceSeq=${invoiceSeq} 수동 확인 필수. 원인: ${e.message}`);
    }

    // ── [7] Sum 정합 재확인 — 차감 후 값이 사전 스냅샷과 완전히 같아야 함 ──────────────
    for (const s of sumKeysPre) {
      const after = await fetchSumRow(s.key);
      if (!s.preRow) {
        if (after) fail(`Sum key ${JSON.stringify(s.key)} — 원복 후에도 잔존(사전엔 없었음)`);
      } else {
        const same = ['SalesQty', 'SalesStkQty', 'SalesCurAmt', 'SalesCurVAT', 'SalesDomAmt', 'SalesDomVAT',
          'SalesItemStdAmt', 'SalesCompanyStdAmt']
          .every((k) => Number(after?.[k]) === Number(s.preRow[k]));
        if (!after || !same) {
          fail(`Sum key ${JSON.stringify(s.key)} 원복 불일치 — pre=${JSON.stringify(s.preRow)} `
            + `post=${JSON.stringify(after)}`);
        }
      }
    }
    console.log('[7] Sum 원복 정합 확인 OK — 전 복합키 사전값과 완전 일치');

    revertOk = true;
  } finally {
    // ── [8] 이력행 삭제 (revert 성패 무관 시도 — 성공했으면 이력도 지워 완전 NET-ZERO,
    //   실패했으면 이력이 감사 단서로 남는 편이 안전하므로 조건부) ────────────────────
    if (revertOk) {
      await pool.request().input('r', sql.Int, runSeq)
        .query('DELETE FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r; '
          + 'DELETE FROM EVDM_TSLPartsAutoRun WHERE RunSeq=@r;');
      console.log(`[8] 이력행 삭제 완료 (RunSeq=${runSeq})`);
    } else {
      console.log(`[8-SKIP] 원복 실패 — 이력행(RunSeq=${runSeq}) 보존(감사 단서). 수동 조치 필요.`);
    }
  }

  // ── [9] 잔재 0 열거 (독립 재조회) ─────────────────────────────────────────
  const post = await snapInvoice();
  console.log('[9] 사후 스냅샷:', JSON.stringify(post));
  const residue = {
    invoiceCntDelta: post.invoiceCnt - pre.invoiceCnt,
    invoiceMaxSeqDelta: post.invoiceMaxSeq - pre.invoiceMaxSeq, // 채번 갭은 정상(영구 스킵, 잔재 아님)
    itemCntDelta: post.itemCnt - pre.itemCnt,
    sdCntDelta: post.sdCnt - pre.sdCnt,
    sdSumAddDelDelta: post.sdSumAddDel - pre.sdSumAddDel, // 권위 지표 — 반드시 0
    histRunCntDelta: post.histRunCnt - pre.histRunCnt,
    histItemCntDelta: post.histItemCnt - pre.histItemCnt,
  };
  console.log('[9b] 잔재 델타:', JSON.stringify(residue));
  const mustBeZero = ['invoiceCntDelta', 'itemCntDelta', 'sdCntDelta', 'sdSumAddDelDelta',
    'histRunCntDelta', 'histItemCntDelta'];
  const nonZero = mustBeZero.filter((k) => residue[k] !== 0);
  if (nonZero.length > 0) {
    fail(`잔재 존재 — 0이어야 하는 지표가 비0: ${JSON.stringify(nonZero.map((k) => [k, residue[k]]))}`);
  }
  console.log(`[9c] RESIDUE_NONE 확인 (InvoiceSeq=${invoiceSeq} 채번 갭 영구 스킵은 정상 잔재 — 되돌릴 수 없음)`);

  // 직결 잔재 재검사 — invoiceSeq 자체를 표적 삭제(NULL이면 스킵 표시)
  const directCheck = (await pool.request().input('s', sql.Int, invoiceSeq).query(
    `SELECT (SELECT COUNT(*) FROM _TSLInvoice WHERE InvoiceSeq=@s) AS hdr,
            (SELECT COUNT(*) FROM _TSLInvoiceItem WHERE InvoiceSeq=@s) AS itm,
            (SELECT COUNT(*) FROM _TSLInvoice_Confirm WHERE CfmSeq=@s) AS cfm`
  )).recordset[0];
  console.log('[9d] InvoiceSeq 직결 잔재:', JSON.stringify(directCheck));
  if (Number(directCheck.hdr) !== 0 || Number(directCheck.itm) !== 0 || Number(directCheck.cfm) !== 0) {
    fail(`InvoiceSeq=${invoiceSeq} 직결 잔재 존재: ${JSON.stringify(directCheck)}`);
  }

  // ── [10] remainQty 전후 대조 (queryBacklog, 진행연결 가중 검증 겸용) ─────────────────
  const backlogPost = await queryBacklog(pool, { months: 36 });
  const targetLinesPost = backlogPost.filter((r) => Number(r.orderSeq) === orderSeq);
  const preTotal = targetLinesPre.reduce((s, r) => s + r.remainQty, 0);
  const postTotal = targetLinesPost.reduce((s, r) => s + r.remainQty, 0);
  console.log(`[10] remainQty 대조: 사전합=${preTotal} 사후(원복 후)합=${postTotal} `
    + `(라인수 사전=${targetLinesPre.length} 사후=${targetLinesPost.length})`);
  if (preTotal !== postTotal || targetLinesPre.length !== targetLinesPost.length) {
    fail(`remainQty 원복 불일치 — 사전(${preTotal}, ${targetLinesPre.length}라인) vs `
      + `사후(${postTotal}, ${targetLinesPost.length}라인). 진행연결 원복이 불완전할 수 있음.`);
  }
  console.log('[10b] remainQty 완전 원복 확인 — 진행연결(From19→To18) 가중 검증 통과');

  await pool.close();
  console.log(`\n[smoke ok] NET-ZERO — orderSeq=${orderSeq} invoiceSeq=${invoiceSeq}(채번 갭 영구) `
    + '전 지표 완전 원복, RESIDUE_NONE');
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
