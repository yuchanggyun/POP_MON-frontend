// .206 통제 1건 스모크 — 부품판매 자동 파이프라인(runInvoiceStep) 실경로 검증 + NET-ZERO 원복.
// [Phase 3 Task 6] 출고확정(execInvoiceDelvCfmChain) A→D 토글 구간 확장 — 명세서 생성 직후,
//   표적 삭제(원 [6]) 전에 출고확정을 실제로 실행·검증·원복한다(아래 [5f]~[5k]).
// [Phase 4 Task 6] 세금계산서(execBillSaveChain m3 → execBillDeleteChain m22) 구간 추가 — 출고확정
//   (A) 검증 직후·명세서 원복(D) 이전에 계산서 저장·전수검증·m22 삭제·로그 delta 실측·SourceDaily
//   역전판정까지 실행한다(아래 [B1]~[B12], `.226` NET-ZERO 대상).
//
// ⚠⚠⚠ 이 스크립트는 운영 `.206`에 실 거래명세서 1건을 생성하고(명세서 생성), 그 위에 실제
//   출고확정(재고 4테이블 반영) + 세금계산서 저장·삭제까지 수행한다. 반드시 사용자 사전 승인 후,
//   대상 OrderSeq를 사용자가 직접 지정한 상태로만 실행한다(Task 7 브리프 Step 2 — 이 태스크 범위
//   밖). Task 6(Phase 3/4 공통)은 이 파일을 **작성만** 하고 `.206`에서는 실행하지 않는다 — 실행은
//   별도 스크래치 하네스로 `.226`(개발 DB) 대상만 수행한다(신원게이트가 `.206` 고정이라 이 파일
//   자체는 `.226`에 못 붙는다).
//
// 사용법(게이트는 반드시 셸에서 주입 — 파일 내부 하드코딩 금지):
//   cd frontend
//   SL_PARTS_AUTO_WRITE_INVOICE=true INVOICE_WRITE_ENABLED=true SL_PARTS_AUTO_WRITE_DELV=true \
//     SL_PARTS_AUTO_WRITE_BILL=true node lib/__smoke__/slPartsAutoRun.smoke.mjs <orderSeq> <userSeq>
//
// 게이트 4종 모두 필요(런타임 파이프라인과 동일 다중 게이트, slPartsAutoRun.mjs 참조):
//   - SL_PARTS_AUTO_WRITE_INVOICE — 이 파이프라인 자체 게이트(기본 OFF, 명세서 생성 Step1)
//   - INVOICE_WRITE_ENABLED       — execInvoiceCreateChain 엔진 게이트(운영 이미 개방, 2026-07-20)
//   - SL_PARTS_AUTO_WRITE_DELV    — execInvoiceDelvCfmChain 전용 게이트(Phase 3 Task 3, 기본 OFF)
//   - SL_PARTS_AUTO_WRITE_BILL    — execBillSaveChain/execBillDeleteChain 전용 게이트(Phase 4, 기본 OFF)
// 하나라도 'true'가 아니면 즉시 ABORT(한 줄도 쓰지 않음).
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
// 절차: ①대상 orderSeq 지정(CLI 인자) ②사전 스냅샷 ③draft 조회 직후 재고(WHStock/LotStock) 사전
//   스냅샷([3d]) ④runInvoiceStep 1건 호출(★DELV 게이트 ON이면 내부에서 Step2/출고확정 'A'까지
//   자동 실행됨 — runInvoiceStep/attemptStep2 참조) ⑤생성물 전수검증 + A 자동실행 결과 검증(IsDelvCfm/
//   재고차감/InOutDaily) ⑤h execInvoiceDelvCfmChain('D')로 명시 원복(이 태스크의 신규 동작) ⑤i~j
//   헤더 원값 복귀 + 재고원장 [3d] 스냅샷과 바이트 대조(NET-ZERO) ⑤k `_TSLInvoiceLog` 허용 예외 확인
//   ⑤m Sum 삼자정합(CurAmt=Price×Qty, Sum기여분=Σ라인CurAmt) ⑥표적 원복(단일 트랜잭션, 명세서 삭제)
//   ⑦이력행 삭제 ⑧잔재 0 열거 ⑨remainQty 전후 대조(queryBacklog)
//
// ── 출고확정(A→D) 구간 — Phase 3 Task 6 추가분, 근거: docs/erp-sl-parts-auto/probes/invoice_delvcfm_m7.md ──
// ⚠ [.226 실행 중 발견, 리뷰 전 필독] `runInvoiceStep`(slPartsAutoRun.mjs)은 `SL_PARTS_AUTO_WRITE_DELV`
// 게이트가 ON이면 Step1(명세서 생성) 직후 **자동으로 attemptStep2(출고확정 'A')를 호출**한다
// ([Phase 3 Task 4] 설계, runInvoiceStep 소스 참조) — 이 스모크가 별도로 'A'를 호출하는 게 아니다
// (호출하면 `_SSLInvoiceDelvCfmCheck`가 "이미 진행되어 처리할 수 없습니다"로 거부한다). 그래서
// "A 이전" 재고 스냅샷은 [4] 호출 **전**(아직 InvoiceSeq도 없는 시점, [3d])에 미리 떠 둔다 — [4] 완료
// 시점엔 이미 A가 반영돼 있어 그 뒤에는 관찰 불가능하다. 이 스모크가 명시적으로 실행하는 유일한
// 신규 상태전이는 **'D'**(원복)뿐이다.
// §3 결론: 실데이터 테이블(`_TSLInvoice`/재고4테이블(`_TLGInOutDaily`/`_TLGInOutStock`/`_TLGWHStock`/
// `_TLGLotStock`))은 A/D 완전 대칭(키 기반 INSERT↔DELETE 또는 델타 상쇄) — 유일한 비대칭은
// `_TSLInvoiceLog`: `WorkingTag='D'`만 감사로그 1행을 남기고(`'A'`는 무기록), 어떤 D도 이 로그를
// 지우지 않는다(§3 표, 운영 실측 LogType 분포 A=0/U=637,362/D=19,011). **이 스모크의 NET-ZERO 판정은
// `_TSLInvoiceLog` 정확히 1건(D 1회분)을 허용 예외로 명시 처리하고, 그 외 전 테이블은 바이트 단위
// 일치를 요구한다.** ord7/ord10(`_SSLInvoiceOutSum`)은 `_TSLInvoiceSum`을 쓰지만 `WHERE
// UMEtcOutKind<>0`(InvoiceDataKind 3/4 전용) 조건 때문에 sl-parts-auto 표준 라인(UMEtcOutKind=0
// 센티널)엔 구조적으로 미터치 — [5l]에서 이 전제를 실측 확인한다(추측 아님). §4: `_SLGInOutMinusCheck`
// (음수재고 통제)는 사후검증이라 INSERT/DELETE 자체를 막지 않는다 — `hasErrorRows` 위반 시
// `execInvoiceDelvCfmChain` 자신의 tx가 rollback하므로(ksXmlWrite.mjs 주석 참조) 실패 시 D 호출이
// 실패로 보고되어 사람이 InvoiceSeq를 수동 확인하게 된다(자동 롤백을 가정하지 않음).
//
// 근거:
//  - 파이프라인: lib/slPartsAutoRun.mjs (runInvoiceStep/queryInvoiceDraft/isPartsAutoInvoiceWriteEnabled)
//  - 체인(생성): lib/ksXmlWrite.mjs (execInvoiceCreateChain, INVOICE_PGM_SEQ=2002821, To18=_TSLInvoiceItem)
//  - 체인(출고확정): lib/ksXmlWrite.mjs (execInvoiceDelvCfmChain, isPartsAutoDelvWriteEnabled)
//  - 진행연결 원천키: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md (FromTableSeq=19)
//  - 원복 방법론 선례: docs/erp-buyreq-web/probes/invoice_netzero_write.md §6/§8/P2/P3
//  - 이력: lib/slPartsAutoLog.mjs (EVDM_TSLPartsAutoRun/RunItem) + lib/__smoke__/slPartsAutoLog.smoke.mjs(선례 패턴)
//  - .226 데이터 실측(Task7 Step1): UMOrderKind=8022003 × SMExpKind=8009001 × Confirm.CfmCode=1 ×
//    WHSeq=782 → 19,227라인/7,083수주 존재(전건 2014년 — "2014 동결" 확인). READ-ONLY.

import { getPool, sql } from '../db.mjs';
import {
  runInvoiceStep, isPartsAutoInvoiceWriteEnabled, isPartsAutoDelvWriteEnabled, queryInvoiceDraft,
  isPartsAutoBillWriteEnabled, queryBillDraft, resolveOppAccSeq,
} from '../slPartsAutoRun.mjs';
import {
  isInvoiceWriteEnabled, execInvoiceDelvCfmChain,
  applyBillDraftDefaults, resolveBillTypeAndEvid, execBillSaveChain, execBillDeleteChain,
} from '../ksXmlWrite.mjs';
import { queryBacklog } from '../slPartsAuto.mjs';
import { validateBillDraft, OPP_ACC_SEQ_BY_BIZ_UNIT, OPP_ACC_SEQ_YUSANG_SAGUB } from '../slPartsAutoRunCodes.mjs';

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
  if (!isPartsAutoDelvWriteEnabled()) {
    fail('SL_PARTS_AUTO_WRITE_DELV 게이트가 꺼져 있습니다(출고확정 실행기 execInvoiceDelvCfmChain 요건). '
      + '셸에서 SL_PARTS_AUTO_WRITE_DELV=true 로 주입한 프로세스로만 실행할 것.');
  }
  if (!isPartsAutoBillWriteEnabled()) {
    fail('SL_PARTS_AUTO_WRITE_BILL 게이트가 꺼져 있습니다(계산서 저장 실행기 execBillSaveChain 요건, '
      + 'Phase 4 Task 6). 셸에서 SL_PARTS_AUTO_WRITE_BILL=true 로 주입한 프로세스로만 실행할 것.');
  }
  console.log(`[0] 대상 orderSeq=${orderSeq}, userSeq=${userSeq}, 게이트 4종 ON 확인`);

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

  // ── [3d] 재고(WHStock/LotStock) 사전 스냅샷 — Phase 3 Task 6, 반드시 [4] 이전에 떠야 함 ──────
  // ⚠ 아래 [4]에서 SL_PARTS_AUTO_WRITE_DELV 게이트가 ON이면 `runInvoiceStep`이 명세서 생성 직후
  // 내부적으로 `attemptStep2`(출고확정 'A')까지 **자동** 실행한다(slPartsAutoRun.mjs runInvoiceStep
  // 소스 확인, [Phase 3 Task 4] 설계 — Step1/Step2가 게이트만 같이 켜져 있으면 한 호출로 묶인다).
  // 즉 [4] 호출이 끝난 시점엔 이미 A가 반영돼 있어 "A 이전" 상태를 그 뒤에 다시 조회할 수 없다 —
  // 그래서 재고 스냅샷은 [4] 호출 **전**(아직 InvoiceSeq도 없는 시점)에 떠야 한다. `_TLGInOutDaily`/
  // `_TLGInOutStock`(InvoiceSeq 키)은 신규 채번이라 생성 전 잔재가 구조적으로 0임이 자명해 스냅샷
  // 불필요 — 대신 아래 [5g]~[5j]에서 그 자명함을 단언(assert)한다. `_TLGWHStock`/`_TLGLotStock`은
  // (WHSeq,ItemSeq,StkYM) 키라 그 조합에 이미 다른 거래의 잔고가 있을 수 있어 반드시 실측 스냅샷.
  const delvKeys = draftPre.items.map((it) => (
    { itemSeq: Number(it.ItemSeq), whSeq: Number(it.WHSeq), unitSeq: Number(it.UnitSeq) }
  ));
  const invoiceYM = String(draftPre.header.InvoiceDate).slice(0, 6);
  async function snapWhLot() {
    const whRows = [];
    const lotRows = [];
    for (const k of delvKeys) {
      const wh = await pool.request()
        .input('ym', sql.NChar(6), invoiceYM).input('wh', sql.Int, k.whSeq).input('it', sql.Int, k.itemSeq)
        .query(`SELECT * FROM _TLGWHStock WHERE CompanySeq=1 AND StkYM=@ym AND WHSeq=@wh AND ItemSeq=@it
                ORDER BY FunctionWHSeq, UnitSeq`);
      whRows.push(wh.recordset);
      const lot = await pool.request()
        .input('ym', sql.NChar(6), invoiceYM).input('wh', sql.Int, k.whSeq).input('it', sql.Int, k.itemSeq)
        .query(`SELECT * FROM _TLGLotStock WHERE CompanySeq=1 AND StkYM=@ym AND WHSeq=@wh AND ItemSeq=@it
                ORDER BY FunctionWHSeq, LotNo, UnitSeq`);
      lotRows.push(lot.recordset);
    }
    return { whRows, lotRows };
  }
  const whLotPre = await snapWhLot();
  console.log(`[3d] 재고 사전 스냅샷(${delvKeys.length}키): `
    + JSON.stringify({
      whRowCnts: whLotPre.whRows.map((r) => r.length), lotRowCnts: whLotPre.lotRows.map((r) => r.length),
    }));
  // 정규화 비교(숫자열 Number() 통일 — mssql decimal이 문자열/숫자 혼재 반환할 수 있어 타입 흔들림 방지)
  function normRows(rows) {
    return rows.map((r) => {
      const o = {};
      for (const k of Object.keys(r).sort()) {
        const v = r[k];
        o[k] = typeof v === 'number' || (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) && /^-?\d+(\.\d+)?$/.test(v))
          ? Number(v) : v;
      }
      return o;
    });
  }
  function deepEqRows(a, b, label) {
    const na = normRows(a);
    const nb = normRows(b);
    if (JSON.stringify(na) !== JSON.stringify(nb)) {
      fail(`[출고확정 원복 불일치] ${label} — pre=${JSON.stringify(na)} post=${JSON.stringify(nb)}`);
    }
  }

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
    // [Task 7 .206 실행 중 발견·정정] `runInvoiceStep`은 [Phase 3 Task 4] 설계대로 게이트 3종 ON 시
    // Step1(명세서)+Step2(출고확정 자동 A)를 각각 별도 RunItem 행으로 기록한다(slPartsAutoRun.mjs
    // attemptStep2의 별도 logStep 호출) — 즉 정상 성공 시 Status='O' 행은 **2건**(Step=1, Step=2)이
    // 정확한 기댓값이다. 이 스모크는 애초 Step2 자동실행 로깅이 추가되기 전(Task5 시절) 가정으로
    // "O행 1건"을 기대해 실제 .206 첫 실행(InvoiceSeq=347330)에서 오탐 ABORT했다 — 시스템 결함이
    // 아니라 이 단언 자체가 stale이었음을 수동 잔재검사로 확인 후 정정(Task 7 보고서 참조).
    const histItem = (await pool.request().input('r', sql.Int, runSeq)
      .query("SELECT * FROM EVDM_TSLPartsAutoRunItem WHERE RunSeq=@r AND Status='O' ORDER BY Step")).recordset;
    if (histItem.length !== 2) fail(`이력 O행 2건(Step1+Step2) 기대, 실제 ${histItem.length}건`);
    const steps = histItem.map((r) => Number(r.Step)).sort((a, b) => a - b);
    if (steps[0] !== 1 || steps[1] !== 2) fail(`이력 O행 Step 구성 1,2 기대, 실제 ${JSON.stringify(steps)}`);
    for (const row of histItem) {
      if (Number(row.InvoiceSeq) !== invoiceSeq) {
        fail(`이력 InvoiceSeq 불일치(Step=${row.Step}): ${row.InvoiceSeq} vs ${invoiceSeq}`);
      }
    }
    console.log('[5d] 이력 검증 OK: 헤더 O=1, RunItem O행 2건(Step1+Step2), InvoiceSeq 전항목 일치');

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

    // ── [5f]~[5m] 출고확정(A→D) 구간 — Phase 3 Task 6, 명세서 삭제([6]) 전에 실행 ──────────────
    // ⚠ [4]에서 SL_PARTS_AUTO_WRITE_DELV 게이트가 ON이면 `runInvoiceStep`이 이미 내부적으로
    // Step2(`attemptStep2`, 출고확정 'A')까지 자동 실행했다(위 [3d] 주석 참조) — 여기서 'A'를 다시
    // 부르지 않는다(부르면 `_SSLInvoiceDelvCfmCheck`가 "이미 진행되어 처리할 수 없습니다"로 거부).
    // 대신 자동 A가 실제로 성공했는지 결과를 검사한 뒤, 이 태스크가 추가하는 신규 동작인 'D'
    // (테스트 전용 원복)만 명시적으로 호출한다.
    const step2Entry = result.steps?.find((s) => s.step === 2);
    if (!step2Entry || step2Entry.status !== 'O') {
      fail(`출고확정 자동 실행(Step2) 실패/스킵 — status=${step2Entry?.status}, `
        + `reason=${step2Entry?.reason}. (게이트 3종 ON 상태에서는 'O' 기대)`);
    }
    console.log(`[5f] Step2(출고확정 A) 자동 실행 확인 OK: status=O, invoiceSeq=${step2Entry.invoiceSeq}`);

    // [5g] A 반영 후 상태 검증 — 헤더/재고. `_TLGInOutDaily`/`_TLGInOutStock`은 InvoiceSeq가
    // 이번에 새로 채번된 값이라 "A 이전 잔재=0"이 스냅샷 없이도 자명(존재할 수 없었음).
    const postA = {
      hdr: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        'SELECT IsDelvCfm, DelvCfmEmpSeq, DelvCfmDate FROM _TSLInvoice WHERE InvoiceSeq=@s'
      )).recordset[0],
      daily: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        'SELECT * FROM _TLGInOutDaily WHERE InOutType=10 AND InOutSeq=@s'
      )).recordset,
      stock: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        `SELECT * FROM _TLGInOutStock WHERE InOutType=10 AND InOutSeq=@s
         ORDER BY InOutSerl, DataKind, InOutDataSerl, InOutSubSerl`
      )).recordset,
    };
    if (postA.hdr.IsDelvCfm !== '1') fail(`A 후 IsDelvCfm='1' 기대, 실제 ${postA.hdr.IsDelvCfm}`);
    if (Number(postA.hdr.DelvCfmEmpSeq) !== userSeq) {
      fail(`A 후 DelvCfmEmpSeq=${userSeq} 기대, 실제 ${postA.hdr.DelvCfmEmpSeq}`);
    }
    if (!postA.hdr.DelvCfmDate) fail('A 후 DelvCfmDate가 NULL입니다(출고확정 시각 미기록)');
    if (postA.daily.length !== 1) fail(`A 후 _TLGInOutDaily 1건(헤더) 기대, 실제 ${postA.daily.length}`);
    if (Number(postA.daily[0].InOutType) !== 10) {
      fail(`A 후 InOutType=10 기대(§ord9 지배값, 정직 게이트 — 실측값 보고 필요), `
        + `실제 ${postA.daily[0].InOutType}`);
    }
    if (postA.stock.length !== delvKeys.length * 2) {
      fail(`A 후 _TLGInOutStock ${delvKeys.length * 2}건(라인당 출고/입고 2행) 기대, `
        + `실제 ${postA.stock.length}`);
    }
    // 재고 차감량 = 라인 수량 — 출고측(InOut=-1) Qty 합이 명세서 라인 Qty 합과 일치해야 함
    const outQtySum = postA.stock.filter((r) => Number(r.InOut) === -1)
      .reduce((s, r) => s + Number(r.Qty), 0);
    const lineQtySum = items.reduce((s, it) => s + Number(it.Qty), 0);
    if (Math.abs(outQtySum - lineQtySum) > 0.0001) {
      fail(`재고 차감량(${outQtySum}) ≠ 라인 수량 합(${lineQtySum})`);
    }
    console.log(`[5g] A 상태 검증 OK: IsDelvCfm=1, DelvCfmEmpSeq=${postA.hdr.DelvCfmEmpSeq}, `
      + `InOutDaily=1(InOutType=${postA.daily[0].InOutType}), InOutStock=${postA.stock.length}, `
      + `출고Qty합=${outQtySum}(라인합 일치)`);

    // ── [B] 세금계산서(Bill) 저장(m3)→전수검증→m22 삭제 — Phase 4 Task 6, `.226` NET-ZERO 확장 ──────
    // 브리프 절차: 명세서 생성→출고확정(A)→**계산서 저장**→검증→**m22 삭제**→출고 D→명세서 삭제→전체 0.
    // 출고확정(A, IsDelvCfm=1) 상태에서 계산서를 발행하는 것이 실제 업무 흐름이므로, 이 구간은 위
    // [5g](A 검증) 직후·아래 [5h](D 원복) 이전에 실행한다. 계산서 자신의 원복(m22)은 이 구간 안에서
    // 완결되므로 [5h]/[6]의 명세서 원복 흐름과는 독립적이다.
    // 근거: docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §1(SourceDaily 18→20)·§4(m22 원복성
    //   + 로그 5테이블 비대칭)·§6(미공급 17필드 파생규칙)·§8.6(OppAccSeq=BizUnit×UMBillKind 결정론).

    // [B1] 계산서 관련 5개 핵심 테이블 + 5개 *Log 테이블 + 이 InvoiceSeq의 SourceDaily(18→20) 사전 스냅샷.
    async function snapBillWorld() {
      const core = (await pool.request().query(`
        SELECT
          (SELECT COUNT(*) FROM _TSLBill) AS billCnt,
          (SELECT COUNT(*) FROM _TSLBillItem) AS billItemCnt,
          (SELECT COUNT(*) FROM _TSLSales) AS salesCnt,
          (SELECT COUNT(*) FROM _TSLSalesItem) AS salesItemCnt,
          (SELECT COUNT(*) FROM _TSLSalesBillRelation) AS relCnt,
          (SELECT COUNT(*) FROM _TSLBillLog) AS billLogCnt,
          (SELECT COUNT(*) FROM _TSLBillItemLog) AS billItemLogCnt,
          (SELECT COUNT(*) FROM _TSLSalesBillRelationLog) AS relLogCnt,
          (SELECT COUNT(*) FROM _TSLSalesLog) AS salesLogCnt,
          (SELECT COUNT(*) FROM _TSLSalesItemLog) AS salesItemLogCnt
      `)).recordset[0];
      const sd1820 = (await pool.request().input('inv', sql.Int, invoiceSeq).query(`
        SELECT COUNT(*) AS cnt FROM _TComSourceDaily
         WHERE FromTableSeq=18 AND ToTableSeq=20 AND FromSeq=@inv`)).recordset[0];
      return {
        billCnt: Number(core.billCnt),
        billItemCnt: Number(core.billItemCnt),
        salesCnt: Number(core.salesCnt),
        salesItemCnt: Number(core.salesItemCnt),
        relCnt: Number(core.relCnt),
        billLogCnt: Number(core.billLogCnt),
        billItemLogCnt: Number(core.billItemLogCnt),
        relLogCnt: Number(core.relLogCnt),
        salesLogCnt: Number(core.salesLogCnt),
        salesItemLogCnt: Number(core.salesItemLogCnt),
        sd1820ForInvoiceCnt: Number(sd1820.cnt),
      };
    }
    const billPre = await snapBillWorld();
    console.log('[B1] 계산서 세계 사전 스냅샷(전사 카운트 + 이 InvoiceSeq의 SourceDaily 18→20):',
      JSON.stringify(billPre));
    if (billPre.sd1820ForInvoiceCnt !== 0) {
      fail(`InvoiceSeq=${invoiceSeq}는 방금 신규 채번된 값인데 이미 18→20 SourceDaily 링크가 `
        + `${billPre.sd1820ForInvoiceCnt}건 존재합니다 — 예상외 상태, 통제 대상 아님.`);
    }

    // [B2] 계산서 초안 조회 + 파생값 확정(m6 재현→§6.2 파생확정→§6.1 SMBillType/EvidSeq 서버조회→
    //   §8.6 OppAccSeq 결정→validateBillDraft). attemptStep3(slPartsAutoRun.mjs)와 동일 순서.
    const rawBillDraft = await queryBillDraft(pool, invoiceSeq);
    const appliedBillDraft = applyBillDraftDefaults(rawBillDraft.header, rawBillDraft.items);
    const { smBillType, evidSeq } = await resolveBillTypeAndEvid(pool, appliedBillDraft.header.SMExpKind);
    const oppAccSeq = await resolveOppAccSeq(
      pool,
      { bizUnit: appliedBillDraft.header.BizUnit, umBillKind: appliedBillDraft.header.UMBillKind },
    );
    const billHeader = {
      ...appliedBillDraft.header, SMBillType: smBillType, EvidSeq: evidSeq, OppAccSeq: oppAccSeq,
    };
    console.log(`[B2] 계산서 초안 확정: BizUnit=${billHeader.BizUnit}, UMBillKind=${billHeader.UMBillKind}, `
      + `SMBillType=${smBillType}, EvidSeq=${evidSeq}, OppAccSeq=${oppAccSeq}`);
    const billValidation = validateBillDraft({ header: billHeader, items: appliedBillDraft.items });
    if (!billValidation.ok) fail(`validateBillDraft 실패: ${billValidation.reason}`);
    console.log('[B2b] validateBillDraft OK — 필수필드/금액정합 통과');

    // [B3] execBillSaveChain(m3, 20스텝) 실행.
    const billChain = await execBillSaveChain(
      pool,
      { header: billHeader, items: appliedBillDraft.items },
      userSeq,
      { sourceLinks: rawBillDraft.sourceLinks },
    );
    if (!billChain.ok) {
      fail(`계산서 저장(m3) 실패 — SP 거부: ${JSON.stringify(billChain.rows)}`);
    }
    const { billSeq, billNo, salesSeq } = billChain;
    console.log(`[B3] 계산서 저장(m3) 성공: billSeq=${billSeq}, billNo=${billNo}, salesSeq=${salesSeq}`);

    // [B4] _TSLBill NOT NULL 27열 실값 검증(0/공백 쓰레기 아님) + OppAccSeq 규칙 재검증(§8.6).
    const billRow = (await pool.request().input('b', sql.Int, billSeq).query(
      'SELECT * FROM _TSLBill WHERE BillSeq=@b')).recordset[0];
    if (!billRow) fail(`_TSLBill BillSeq=${billSeq} 조회 실패 — 저장이 커밋됐는데 행이 없음`);
    const BILL_NOT_NULL_27 = [
      'CompanySeq', 'BillSeq', 'BizUnit', 'SMExpKind', 'BillDate', 'SMBillType', 'UMBillKind',
      'DeptSeq', 'EmpSeq', 'CustSeq', 'CurrSeq', 'ExRate', 'Gwon', 'Ho', 'FundArrangeDate',
      'PrnReqDate', 'SMBilling', 'IsPrint', 'IsDate', 'IsCust', 'EvidSeq', 'Remark', 'AccSeq',
      'VatAccSeq', 'OppAccSeq', 'LastUserSeq', 'LastDateTime',
    ];
    for (const col of BILL_NOT_NULL_27) {
      if (billRow[col] === null || billRow[col] === undefined) fail(`_TSLBill.${col}가 NULL입니다(BillSeq=${billSeq})`);
    }
    const expectedOpp = Number(billRow.UMBillKind) === 8027011
      ? OPP_ACC_SEQ_YUSANG_SAGUB
      : OPP_ACC_SEQ_BY_BIZ_UNIT[Number(billRow.BizUnit)];
    if (expectedOpp === undefined) {
      fail(`_TSLBill.BizUnit=${billRow.BizUnit}에 대한 OppAccSeq 매핑이 스모크 자체에 없습니다 — `
        + '§8.6 맵 밖의 BizUnit(예상외).');
    }
    if (Number(billRow.OppAccSeq) !== Number(expectedOpp)) {
      fail(`_TSLBill.OppAccSeq=${billRow.OppAccSeq} 기대값(${expectedOpp}, BizUnit=${billRow.BizUnit}/`
        + `UMBillKind=${billRow.UMBillKind}) 불일치`);
    }
    if (Number(billRow.SlipSeq ?? 0) !== 0) {
      fail(`_TSLBill.SlipSeq=${billRow.SlipSeq} — 종착점 정의(0=전표 미생성) 위반`);
    }
    console.log(`[B4] _TSLBill NOT NULL 27열 실값 검증 OK, OppAccSeq=${billRow.OppAccSeq}(규칙 일치), `
      + `SlipSeq=${billRow.SlipSeq ?? 0}(종착점 확인)`);

    // [B5] _TSLBillItem NOT NULL 14열 실값 검증.
    const billItems = (await pool.request().input('b', sql.Int, billSeq).query(
      'SELECT * FROM _TSLBillItem WHERE BillSeq=@b ORDER BY BillSerl')).recordset;
    if (billItems.length !== appliedBillDraft.items.length) {
      fail(`_TSLBillItem 행수 불일치: 기대 ${appliedBillDraft.items.length}, 실제 ${billItems.length}`);
    }
    const BILLITEM_NOT_NULL_14 = [
      'CompanySeq', 'BillSeq', 'BillSerl', 'BillPrtDate', 'Qty', 'Price', 'CurAmt', 'CurVAT',
      'KorPrice', 'DomAmt', 'DomVAT', 'Remark', 'LastUserSeq', 'LastDateTime',
    ];
    for (const it of billItems) {
      for (const col of BILLITEM_NOT_NULL_14) {
        if (it[col] === null || it[col] === undefined) {
          fail(`_TSLBillItem.${col}가 NULL입니다(BillSerl=${it.BillSerl})`);
        }
      }
      if (Number(it.Qty) === 0) fail(`_TSLBillItem.Qty=0(BillSerl=${it.BillSerl}) — 쓰레기 라인 의심`);
    }
    console.log(`[B5] _TSLBillItem ${billItems.length}행 NOT NULL 14열 실값 검증 OK`);

    // [B6] _TSLSalesBillRelation 연결 정합(BillSeq→SalesSeq 전 라인 일치).
    const rel = (await pool.request().input('b', sql.Int, billSeq).query(
      'SELECT * FROM _TSLSalesBillRelation WHERE BillSeq=@b ORDER BY SalesSerl')).recordset;
    if (rel.length === 0) fail('_TSLSalesBillRelation 0행 — 계산서-매출 연결 없음(생성 직후 예상외)');
    for (const r of rel) {
      if (Number(r.SalesSeq) !== salesSeq) {
        fail(`_TSLSalesBillRelation.SalesSeq=${r.SalesSeq} 기대 ${salesSeq} 불일치(SalesSerl=${r.SalesSerl})`);
      }
    }
    console.log(`[B6] _TSLSalesBillRelation ${rel.length}행 — 전부 SalesSeq=${salesSeq} 일치`);

    // [B7] SourceDaily(From18→To20) 생성 확인 — §1 판정(Bill이 아니라 Sales가 진행연결 대상) 실증.
    const sdLinksPostSave = (await pool.request().input('inv', sql.Int, invoiceSeq).query(`
      SELECT * FROM _TComSourceDaily WHERE FromTableSeq=18 AND ToTableSeq=20 AND FromSeq=@inv
       ORDER BY ToSerl`)).recordset;
    if (sdLinksPostSave.length === 0) fail('SourceDaily(18→20) 생성 확인 실패 — 0행(§1 판정과 불일치)');
    for (const l of sdLinksPostSave) {
      if (Number(l.ToSeq) !== salesSeq) fail(`SourceDaily.ToSeq=${l.ToSeq} 기대 salesSeq=${salesSeq} 불일치`);
      if (Number(l.ADD_DEL) !== 1) fail(`SourceDaily.ADD_DEL=${l.ADD_DEL} 기대 1 불일치`);
    }
    console.log(`[B7] SourceDaily(18→20) ${sdLinksPostSave.length}행 생성 확인 OK — 전 라인 ToSeq=salesSeq/ADD_DEL=1`);

    // [B8] ★로그 delta 실측(저장 전후, probe §4.3 정정본 요구사항) — "'A' 전용 저장은 5테이블 무잔재"
    //   가설을 실측으로 확정/반증한다(추측 금지).
    const billPostSave = await snapBillWorld();
    const saveLogDelta = {
      billLogDelta: billPostSave.billLogCnt - billPre.billLogCnt,
      billItemLogDelta: billPostSave.billItemLogCnt - billPre.billItemLogCnt,
      relLogDelta: billPostSave.relLogCnt - billPre.relLogCnt,
      salesLogDelta: billPostSave.salesLogCnt - billPre.salesLogCnt,
      salesItemLogDelta: billPostSave.salesItemLogCnt - billPre.salesItemLogCnt,
    };
    console.log('[B8] 저장(m3, WorkingTag=A 전용) 후 5개 *Log 테이블 delta 실측:', JSON.stringify(saveLogDelta));
    const nonZeroSaveLog = Object.entries(saveLogDelta).filter(([, v]) => v !== 0);
    if (nonZeroSaveLog.length > 0) {
      console.warn(`[B8-WARN] 저장(m3, 'A' 전용 신규생성)에서 로그 잔재 발생 — probe §4.3 "무잔재" 가설과 `
        + `다름(반증): ${JSON.stringify(nonZeroSaveLog)}`);
    } else {
      console.log('[B8b] probe §4.3 "A 전용 저장은 로그 무잔재" 가설 실측 확정(전부 0)');
    }

    // [B9] m22 삭제(execBillDeleteChain, WorkingTag=D) — 계산서 자체의 원복.
    const billDeleteChain = await execBillDeleteChain(pool, { billSeq }, userSeq);
    if (!billDeleteChain.ok) {
      fail(`m22 삭제 실패 — rows=${JSON.stringify(billDeleteChain.rows)}. BillSeq=${billSeq}가 `
        + '잔류 상태 — 수동 확인 필수.');
    }
    console.log(`[B9] m22 삭제(execBillDeleteChain, WorkingTag=D) 완료: billSeq=${billSeq}`);

    // [B10] m22 삭제 후 핵심 5테이블 잔재 0 확인(전사 델타) + 직결 잔재 재검사(billSeq/salesSeq 표적).
    const billPostDelete = await snapBillWorld();
    const coreResidue = {
      billCntDelta: billPostDelete.billCnt - billPre.billCnt,
      billItemCntDelta: billPostDelete.billItemCnt - billPre.billItemCnt,
      salesCntDelta: billPostDelete.salesCnt - billPre.salesCnt,
      salesItemCntDelta: billPostDelete.salesItemCnt - billPre.salesItemCnt,
      relCntDelta: billPostDelete.relCnt - billPre.relCnt,
    };
    console.log('[B10] m22 삭제 후 핵심 5테이블 전사 델타(전부 0 기대):', JSON.stringify(coreResidue));
    const nonZeroCore = Object.entries(coreResidue).filter(([, v]) => v !== 0);
    if (nonZeroCore.length > 0) {
      fail(`m22 삭제 후 핵심 테이블 잔재 존재 — 0이어야 하는데 비0: ${JSON.stringify(nonZeroCore)}`);
    }
    const directBill = (await pool.request().input('b', sql.Int, billSeq).query(`
      SELECT (SELECT COUNT(*) FROM _TSLBill WHERE BillSeq=@b) AS bill,
             (SELECT COUNT(*) FROM _TSLBillItem WHERE BillSeq=@b) AS item,
             (SELECT COUNT(*) FROM _TSLSalesBillRelation WHERE BillSeq=@b) AS rel`)).recordset[0];
    const directSales = (await pool.request().input('sa', sql.Int, salesSeq).query(`
      SELECT (SELECT COUNT(*) FROM _TSLSales WHERE SalesSeq=@sa) AS sales,
             (SELECT COUNT(*) FROM _TSLSalesItem WHERE SalesSeq=@sa) AS item`)).recordset[0];
    if (Number(directBill.bill) !== 0 || Number(directBill.item) !== 0 || Number(directBill.rel) !== 0) {
      fail(`BillSeq=${billSeq} 직결 잔재 존재: ${JSON.stringify(directBill)}`);
    }
    if (Number(directSales.sales) !== 0 || Number(directSales.item) !== 0) {
      fail(`SalesSeq=${salesSeq} 직결 잔재 존재: ${JSON.stringify(directSales)}`);
    }
    console.log('[B10b] 직결 잔재 재검사 OK — BillSeq/SalesSeq 전부 0(RESIDUE_NONE, 채번갭만 영구)');

    // [B11] ★로그 delta 실측(m22 삭제 전후) — §4.3 "삭제는 항상 5테이블 순증" 가설 확정.
    const deleteLogDelta = {
      billLogDelta: billPostDelete.billLogCnt - billPostSave.billLogCnt,
      billItemLogDelta: billPostDelete.billItemLogCnt - billPostSave.billItemLogCnt,
      relLogDelta: billPostDelete.relLogCnt - billPostSave.relLogCnt,
      salesLogDelta: billPostDelete.salesLogCnt - billPostSave.salesLogCnt,
      salesItemLogDelta: billPostDelete.salesItemLogCnt - billPostSave.salesItemLogCnt,
    };
    console.log('[B11] m22 삭제(WorkingTag=D) 후 5개 *Log 테이블 delta 실측:', JSON.stringify(deleteLogDelta));
    const nonPlusOneDeleteLog = Object.entries(deleteLogDelta).filter(([, v]) => v !== 1);
    if (nonPlusOneDeleteLog.length > 0) {
      console.warn(`[B11-WARN] m22 삭제 로그 delta가 "테이블당 정확히 +1"(§4.3 예상)과 다름: `
        + `${JSON.stringify(nonPlusOneDeleteLog)} — 실측값을 그대로 허용예외 목록에 반영할 것`);
    } else {
      console.log('[B11b] probe §4.3 "삭제는 5테이블 각 +1 순증" 가설 실측 확정(전부 정확히 1)');
    }

    // [B12] SourceDaily(18→20) 역전 여부 실측(probe §4.4 "확인불가" → 이번에 확정, 추측 금지).
    const sdLinksPostDelete = (await pool.request().input('inv', sql.Int, invoiceSeq).query(`
      SELECT * FROM _TComSourceDaily WHERE FromTableSeq=18 AND ToTableSeq=20 AND FromSeq=@inv`)).recordset;
    console.log(`[B12] m22 삭제 후 SourceDaily(18→20, FromSeq=${invoiceSeq}) 잔존행: `
      + `${sdLinksPostDelete.length}건 ${JSON.stringify(sdLinksPostDelete)}`);
    const sourceDailyReversedOnDelete = sdLinksPostDelete.length === 0;
    console.log(`[B12b] SourceDaily 역전 판정(확정): `
      + `${sourceDailyReversedOnDelete ? '역전됨(m22가 삭제까지 수행)' : '역전 안 됨(잔재로 남음)'}`);

    console.log(`\n[B DONE] 계산서(Bill) 저장→검증→m22 삭제 NET-ZERO 확인 완료 — billSeq=${billSeq}(채번갭 영구), `
      + `saveLogDelta=${JSON.stringify(saveLogDelta)}, deleteLogDelta=${JSON.stringify(deleteLogDelta)}, `
      + `sourceDailyReversedOnDelete=${sourceDailyReversedOnDelete}`);

    // [5h] D: 원복(출고취소) — 계산서 구간([B])이 이미 완결·원복된 뒤 이어서 실행하는 상태전이
    //   (Phase 3 Task 6 도입 당시엔 "유일한" 신규 상태전이였으나, Phase 4 Task 6에서 [B] 구간이
    //   추가되어 지금은 이 D 토글이 두 번째로 실행되는 명시적 상태전이다).
    const chainD = await execInvoiceDelvCfmChain(pool, { invoiceSeq, workingTag: 'D' }, userSeq);
    if (!chainD.ok) {
      fail(`출고확정 원복(D) 실패 — rows=${JSON.stringify(chainD.rows)}. `
        + `InvoiceSeq=${invoiceSeq}가 출고확정 상태(IsDelvCfm=1)로 잔류 — 수동 확인 필수.`);
    }
    console.log('[5h] 출고확정 D 완료(체인 commit) — 원상복귀 시도');

    // [5i] D 후 상태 검증 — 헤더 3열이 미확정 원값(probe §3 ord6: IsDelvCfm='0'/EmpSeq=0/Date=NULL)
    // 으로, InOutDaily/InOutStock이 0건으로 되돌아가야 한다(동일 키 DELETE, §3 대칭성 근거).
    const postD = {
      hdr: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        'SELECT IsDelvCfm, DelvCfmEmpSeq, DelvCfmDate FROM _TSLInvoice WHERE InvoiceSeq=@s'
      )).recordset[0],
      daily: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        'SELECT * FROM _TLGInOutDaily WHERE InOutType=10 AND InOutSeq=@s'
      )).recordset,
      stock: (await pool.request().input('s', sql.Int, invoiceSeq).query(
        'SELECT * FROM _TLGInOutStock WHERE InOutType=10 AND InOutSeq=@s'
      )).recordset,
    };
    if (postD.hdr.IsDelvCfm !== '0' || Number(postD.hdr.DelvCfmEmpSeq) !== 0
      || postD.hdr.DelvCfmDate !== null) {
      fail(`D 후 헤더 원값 불일치(IsDelvCfm='0'/DelvCfmEmpSeq=0/DelvCfmDate=NULL 기대) — `
        + `실제 ${JSON.stringify(postD.hdr)}`);
    }
    if (postD.daily.length !== 0) fail(`D 후 _TLGInOutDaily 0건 기대, 실제 ${postD.daily.length}`);
    if (postD.stock.length !== 0) fail(`D 후 _TLGInOutStock 0건 기대, 실제 ${postD.stock.length}`);
    console.log('[5i] D 상태 검증 OK: 헤더 원값 복귀(0/0/NULL), InOutDaily/InOutStock 0건');

    // [5j] 재고원장(WHStock/LotStock) NET-ZERO — [3d]에서 뜬 "A 이전" 스냅샷과 바이트 단위 대조.
    const whLotPost = await snapWhLot();
    for (let i = 0; i < delvKeys.length; i += 1) {
      deepEqRows(whLotPre.whRows[i], whLotPost.whRows[i], `_TLGWHStock[${JSON.stringify(delvKeys[i])}]`);
      deepEqRows(whLotPre.lotRows[i], whLotPost.lotRows[i], `_TLGLotStock[${JSON.stringify(delvKeys[i])}]`);
    }
    console.log('[5j] 재고원장 NET-ZERO 확인 OK — _TLGWHStock/_TLGLotStock 전 키 [3d] 사전값과 바이트 일치');

    // [5k] _TSLInvoiceLog — 허용 예외(§3): 'A'는 무기록, 'D'만 감사행 1건. 이 InvoiceSeq는 방금
    // 채번된 신규값이라 사전행이 구조적으로 0 — 즉 사후 카운트가 곧 "이 왕복이 남긴 잔재"다.
    const logCnt = (await pool.request().input('s', sql.Int, invoiceSeq).query(
      'SELECT COUNT(*) AS cnt FROM _TSLInvoiceLog WHERE InvoiceSeq=@s'
    )).recordset[0].cnt;
    if (Number(logCnt) !== 1) {
      fail(`_TSLInvoiceLog 1건(D 1회당 감사행 1건, §3 허용 예외) 기대, 실제 ${logCnt}건`);
    }
    console.log(`[5k] _TSLInvoiceLog 허용 예외 확인 OK — InvoiceSeq=${invoiceSeq} 감사행 정확히 1건(D만 기록, A는 무기록)`);

    // [5l] _SSLInvoiceOutSum(ord7/ord10) 무영향 확인 — 이 SP는 `_TSLInvoiceSum`에 쓰되
    // `WHERE C.UMEtcOutKind <> 0`(sp_helptext 실측, InvoiceDataKind 3/4 전용)라 우리 라인의
    // UMEtcOutKind가 전부 0(ITEM_SENTINELS 기본값)이면 이 스텝은 구조적으로 0행 — 위 [5e] Sum
    // 사후확인(InvoiceDataKind=1)과 겹치지 않는 별개 테이블 사용을 재확인할 필요가 없어진다.
    for (const it of items) {
      if (Number(it.UMEtcOutKind) !== 0) {
        fail(`UMEtcOutKind=0 기대(그래야 _SSLInvoiceOutSum WHERE절이 이 라인을 제외) — `
          + `InvoiceSerl=${it.InvoiceSerl}, 실제 UMEtcOutKind=${it.UMEtcOutKind}. `
          + '_TSLInvoiceSum(InvoiceDataKind=3/4) 별도 NET-ZERO 검증 필요(미구현) — 사람 확인 요망.');
      }
    }
    console.log('[5l] _SSLInvoiceOutSum 무영향 확인 OK — 전 라인 UMEtcOutKind=0(InvoiceDataKind 3/4 미터치)');

    // [5m] Sum 삼자정합 — 라인 CurAmt=Price×Qty, _TSLInvoiceSum(InvoiceDataKind=1) 기여분=Σ라인CurAmt
    for (const it of items) {
      const expected = Number(it.Price) * Number(it.Qty);
      if (Math.abs(Number(it.CurAmt) - expected) > 0.01) {
        fail(`라인 CurAmt 불일치 InvoiceSerl=${it.InvoiceSerl}: CurAmt=${it.CurAmt}, `
          + `Price×Qty=${expected}(Price=${it.Price}, Qty=${it.Qty})`);
      }
    }
    const lineCurAmtByKey = new Map();
    for (const it of items) {
      const k = JSON.stringify(sumKeyOf(it));
      lineCurAmtByKey.set(k, (lineCurAmtByKey.get(k) ?? 0) + Number(it.CurAmt));
    }
    for (const s of sumKeysPost) {
      const k = JSON.stringify(s.key);
      const ourContribution = Number(s.postRow.SalesCurAmt) - Number(s.preRow?.SalesCurAmt ?? 0);
      const expected = lineCurAmtByKey.get(k) ?? 0;
      if (Math.abs(ourContribution - expected) > 0.01) {
        fail(`Sum 삼자정합 불일치 key=${k}: Sum기여분=${ourContribution}, Σ라인CurAmt=${expected}`);
      }
    }
    console.log('[5m] Sum 삼자정합 확인 OK — 전 라인 CurAmt=Price×Qty, Sum 기여분=Σ라인CurAmt');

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
