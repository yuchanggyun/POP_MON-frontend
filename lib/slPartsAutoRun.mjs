/**
 * 부품판매 자동 파이프라인 Phase 2 Task 2 — 수주→거래명세서 초안 빌더 서버 조회 (원시 SQL, READ-ONLY).
 *
 * 실측 근거: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md
 *   §1.3(점프 SP 식별) / §2(파라미터 계약) / §3(EXEC 실측) / §5(진행연결 원천키).
 *
 * ⚠ 이 모듈은 SELECT/EXEC(읽기전용 조회 SP)만 한다. DML 금지.
 * ⚠ `ksXml.mjs`/`ksXmlWrite.mjs`는 병렬세션 충돌 회피를 위해 이번 태스크에서 수정하지 않는다
 *   (Global Constraints). `escapeXml`만 그대로 재사용하고, 봉투 조립·EXEC 바인딩은 이 모듈이
 *   probe 스크립트(`lib/__smoke__/slPartsAutoDraft.probe.mjs` `execReadOnly`)와 동일한 패턴으로
 *   자체 보유한다 — ksXml.mjs의 SP_WHITELIST를 건드리지 않는다.
 */
import { sql } from './db.mjs';
import { escapeXml } from './ksXml.mjs';
import {
  buildDraftHeader, mapOrderLineToInvoiceItem, recalcPartialAmounts, validateDraft, precheckFailReason,
  mapInvoiceToBillDraft, validateBillDraft, resolveOppAccSeqPure,
} from './slPartsAutoRunCodes.mjs';
import { queryTargets } from './slPartsAuto.mjs';
import { groupOrders } from './slPartsAutoCodes.mjs';
import { precheckCredit, precheckMinPrice } from './slInvoice.mjs';
import { evaluatePrecheck } from './slInvoiceCodes.mjs';
import {
  execInvoiceCreateChain, execInvoiceDelvCfmChain, firstErrorMessage,
  applyBillDraftDefaults, resolveBillTypeAndEvid, execBillSaveChain,
} from './ksXmlWrite.mjs';
import { createRun, logStep, closeRun } from './slPartsAutoLog.mjs';

// probe §2.1/§2.3 EXEC 실측 봉투(§3) 그대로: 표준 8-파라미터 시그니처, xmlFlags=2(element-centric).
const JUMP_SERVICE_SEQ = 2178; // svc 2178 — _SSLOrderQuery(m6)/_SSLOrderJumpItemQuery(m12) 공용
const ORDER_PGM_SEQ = 2000037; // FrmSLOrderOption_evdm — probe §3 EXEC 테스트가 사용한 @PgmSeq

// [Phase 2 Task 5 리뷰 지적 Critical] 거래명세서일자(YYYYMMDD) — 서버 로컬시각 기준 오늘.
// 데스크톱 기본값(fltInvoiceDate=오늘)·자매 화면 `pages/sl-invoice/index.js` `todayYmd()`(브라우저
// 로컬시각)와 동일 관례를 서버 쪽에 재현한다. 이 모듈은 일반 Node 서버 코드(mssql import)이므로
// `new Date()` 사용이 정당하다 — 순수함수(slPartsAutoRunCodes.mjs buildDraftHeader)는 여기서
// 계산한 값을 파라미터로만 받는다(비결정성을 순수 모듈 밖으로 격리).
function todayYmd() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

/** { OrderSeq: 432426 } → '<ROOT><DataBlock1><OrderSeq>432426</OrderSeq></DataBlock1></ROOT>' */
function buildEnvelope(blockName, fields) {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

/**
 * 점프조회 SP 1종 EXEC — probe §2 표준 8-파라미터 봉투(§3 실측과 동일 바인딩).
 * ⚠ 화이트리스트 없이 이 모듈 안에서만 호출하는 SP명을 하드코딩한다(호출부 미노출) — 임의
 *   SP명을 받아 EXEC하는 범용 함수가 아니다(주입 방지, ksXml.mjs execQuerySp와 동일 원칙을
 *   파일 분리 상태로 유지).
 */
async function execJumpSp(pool, spName, blockName, fields) {
  const xml = buildEnvelope(blockName, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, JUMP_SERVICE_SEQ);
  // WorkingTag='Q' — probe §2.1/§2.3 "실사용 키" 서술은 두 SP(_SSLOrderQuery/_SSLOrderJumpItemQuery)
  // 모두 OrderSeq/OrderSerl/OrderSubSerl만 열거하고 WorkingTag는 언급하지 않는다. 인접 SP
  // `_SSLOrderJumpCheck`(같은 8-파라미터 `_SCAOpenXmlToTemp` 패턴, probe §2.2)는 소스 실측
  // (sys.sql_modules)으로 "@WorkingTag는 선언만 되고 본문에서 단 한 번도 참조·분기되지 않는 죽은
  // 파라미터"임이 확인됐다 — Query/JumpItemQuery도 같은 표준 패턴이라 미사용일 가능성이 높다(다만
  // 이 두 SP 소스 자체는 별도로 재실측하지 않았다). probe 스모크(§7)는 'OrderINV'를 썼으나 이 모듈은
  // 표준 조회 태그 'Q'를 사용 — 조회 전용 SP(DML 0건 확정)라 WorkingTag 값에 결과가 좌우되지 않고,
  // 라이브 스모크(OrderSeq=432426)로 실제 응답을 확인했다(리뷰 지적 Fix 2).
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, ORDER_PGM_SEQ);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}

/**
 * 수주 1건 → 거래명세서 초안(헤더+라인+진행연결 원천키).
 *
 * ★ probe §2.3 concern: `_SSLOrderJumpItemQuery`의 `@OrderSerl`/`@OrderSubSerl` 스칼라 대입이
 *   `WHERE` 없는 `SELECT @x=col FROM #temp`라 다건 입력 시 비결정적이다. **반드시 1 OrderSeq당
 *   1회, OrderSerl 없이(헤더 단위 점프) 호출한다** — 여러 수주를 한 번에 묶지 않는다.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} orderSeq
 * @param {Array<{orderSerl:number, remainQty:number}>} backlogLines
 *   해당 orderSeq의 백로그 라인(Task 1 `queryBacklog`/`queryTargets` 산출 shape) — `remainQty`
 *   출처. 점프 SP가 반환하는 라인 중 backlogLines에 없는 라인(잔량 0 이하로 이미 걸러졌거나,
 *   `_SSLOrderJumpItemQuery`의 `IsStop IS NULL` 묵시 제외 대상, probe §6)은 초안에서 제외한다.
 *
 * [Phase 3 Task 2] 부분출고(점프 원본 Qty≠remainQty) 라인은 `mapOrderLineToInvoiceItem` 직후
 * `recalcPartialAmounts`(slPartsAutoRunCodes.mjs, probe `partial_amount_formula.md` §3)를 거쳐
 * CurAmt/CurVAT/DomAmt/DomVAT를 재계산하고 PARTIAL_SHIPMENT 안전망 플래그를 제거한다 — Phase 2에서
 * 부분출고를 전부 FAIL시키던 fail-loud 안전망이 이제 실제 재계산으로 대체된다(전량 라인은 무변경).
 * @returns {Promise<{header: object, items: object[], sourceLinks: Array<{fromTableSeq:number, fromSeq:number, fromSerl:number, qty:number}>}>}
 */
export async function queryInvoiceDraft(pool, orderSeq, backlogLines) {
  if (!Number.isInteger(orderSeq) || orderSeq <= 0) {
    throw new Error(`queryInvoiceDraft: orderSeq가 유효하지 않습니다 (${orderSeq})`);
  }
  if (!Array.isArray(backlogLines) || backlogLines.length === 0) {
    throw new Error('queryInvoiceDraft: backlogLines가 비어있습니다');
  }

  const headerRows = await execJumpSp(pool, '_SSLOrderQuery', 'DataBlock1', { OrderSeq: orderSeq });
  const jumpHeaderRow = headerRows[0] ?? null;
  if (!jumpHeaderRow) {
    throw new Error(`queryInvoiceDraft: 헤더 조회 결과 없음 (OrderSeq=${orderSeq})`);
  }

  const itemRows = await execJumpSp(pool, '_SSLOrderJumpItemQuery', 'DataBlock2', { OrderSeq: orderSeq });

  const remainByOrderSerl = new Map(
    backlogLines.map((l) => [Number(l.orderSerl), Number(l.remainQty)])
  );

  const items = [];
  const sourceLinks = [];
  for (const jumpRow of itemRows) {
    const orderSerl = Number(jumpRow.OrderSerl);
    const remainQty = remainByOrderSerl.get(orderSerl);
    if (remainQty === undefined) continue; // 백로그 비대상 라인 — 초안에서 제외

    const mappedItem = mapOrderLineToInvoiceItem(jumpRow, remainQty);
    items.push(recalcPartialAmounts(mappedItem, remainQty));
    sourceLinks.push({
      fromTableSeq: 19, // _TCOMProgTable ProgTableSeq=19(_TSLOrderItem) — probe §5 권위
      fromSeq: jumpRow.OrderSeq,
      fromSerl: jumpRow.OrderSerl,
      qty: remainQty,
    });
  }

  // [Phase 2 Task 5 리뷰 지적 Critical] InvoiceDate=서버 오늘 주입 — 헤드리스 배치엔 UI가 없어
  // 이전처럼 null로 두면 `_SCOMCloseCheck`(마감통제)가 전건을 'F' 처리한다.
  const header = buildDraftHeader(jumpHeaderRow, undefined, todayYmd());
  return { header, items, sourceLinks };
}

// ─── Phase 4 Task 2 — 세금계산서(Bill) 초안 빌더 서버 조회 (원시 SQL, READ-ONLY) ─────
//
// 실측 근거: docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §2(m6 점프조회 계약·매핑).
// ⚠ 쓰기 0 — SELECT/EXEC(읽기전용 조회 SP)만. DML 금지.
// svc 2327 m6("Bill2Jump") 5스텝 중 이 함수가 재현하는 것은 조회 2종뿐이다(헤더/라인) —
// 검증(`_SSLInvoiceJumpCheck`)·진행연결조회(`_SCOMSourceDailyJumpQuery`)는 이 초안 빌더의
// 책임이 아니다(probe §2.1 ord3/ord4, Task 3/이후 범위).

const BILL_JUMP_SERVICE_SEQ = 2328; // probe §2.2 EXEC 실측 — 헤더/라인 공용 @ServiceSeq
const BILL_JUMP_PGM_SEQ = 2002821; // FrmSLInvoice_evdm — probe §2.2 EXEC 테스트가 사용한 @PgmSeq

/**
 * m6 점프조회 SP 1종 EXEC — probe §2.2 실측과 동일 8-파라미터 봉투(WorkingTag='', UserSeq=0).
 * ⚠ 화이트리스트 없이 이 모듈 안에서만 호출하는 SP명을 하드코딩한다(호출부 미노출) — queryInvoiceDraft의
 *   execJumpSp와 동일 원칙(주입 방지), ServiceSeq/PgmSeq가 달라 별도 헬퍼로 분리한다.
 */
async function execBillJumpSp(pool, spName, blockName, fields) {
  const xml = buildEnvelope(blockName, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, BILL_JUMP_SERVICE_SEQ);
  req.input('WorkingTag', sql.NVarChar(10), ''); // probe §2.2 실측 EXEC과 동일(빈 문자열)
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, BILL_JUMP_PGM_SEQ);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}

/**
 * 거래명세서(InvoiceSeq) 1건 → 세금계산서 초안(헤더+라인+sourceLinks). m6 조회 SP 2종
 * (`_SSLInvoiceJumpQuery`/`_SSLInvoiceItemJumpQuery`, probe §2.1 ord1/ord5) 재현 후
 * `mapInvoiceToBillDraft`(순수 매핑)에 통과시킨다. 쓰기 0.
 *
 * [Phase 4 Task 4 Step 0] `mapInvoiceToBillDraft`가 이제 Sales 라인 보강 7필드(ItemSeq/UnitSeq/
 * STDUnitSeq/STDQty/WHSeq/LotNo/SerialNo)와 `sourceLinks`(ord17 입력)까지 함께 실어 반환한다 —
 * `execBillSaveChain`이 요구하는 필드 계약과 그대로 맞아떨어진다(assertSalesItemLineFields/
 * `_SCOMSourceDailySave` 공급원, invoice_to_bill_jump.md §6/§7.1).
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} invoiceSeq
 * @returns {Promise<{header: object, items: object[], sourceLinks: Array<{invoiceSeq:number|null,
 *   invoiceSerl:number|null, qty:number|null, stdQty:number|null}>}>}
 */
export async function queryBillDraft(pool, invoiceSeq) {
  if (!Number.isInteger(invoiceSeq) || invoiceSeq <= 0) {
    throw new Error(`queryBillDraft: invoiceSeq가 유효하지 않습니다 (${invoiceSeq})`);
  }

  const headerRows = await execBillJumpSp(pool, '_SSLInvoiceJumpQuery', 'DataBlock1', { InvoiceSeq: invoiceSeq });
  const headerRow = headerRows[0] ?? null;
  if (!headerRow) {
    throw new Error(`queryBillDraft: 헤더 조회 결과 없음 (InvoiceSeq=${invoiceSeq})`);
  }

  const itemRows = await execBillJumpSp(pool, '_SSLInvoiceItemJumpQuery', 'DataBlock2', { InvoiceSeq: invoiceSeq });

  return mapInvoiceToBillDraft(headerRow, itemRows);
}

// ─── [Phase 4 마지막 블로커 정정] OppAccSeq(상대계정) 자동 결정 — 서버부(DB 조회) ────────
//
// ★ 권위: docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §8(뒤집힌 판정: ③확인불가 →
//   ①결정 규칙 존재 — 통제변수 오류 CustSeq/DeptSeq → BizUnit×UMBillKind로 정정). 순수 판정
//   규칙(유상사급 분기 + BizUnit 맵)은 `resolveOppAccSeqPure`(slPartsAutoRunCodes.mjs)에 있다 —
//   이 모듈은 그 규칙이 참조하는 "살아있는 후보 집합"을 DB 직접 조회로 가져오는 접근 부분만
//   담당한다(순수/서버 분리 원칙, 파일 전체 관례와 동일).
// ★ [2026-07-29 결함 수정] 이전엔 이 후보 집합을 코드도움 SP `_SCACodeHelpSlipAutoEnvRowAccSeq`를
//   매 run EXEC해서 얻었다(`frontend/lib/__smoke__/oppAccSeq.probe.mjs` §1~3, Param1=3569/
//   Param2='1'). 그런데 그 SP의 EXECUTE 권한이 회수됐다(컨트롤러 실측:
//   "The EXECUTE permission was denied on the object '_SCACodeHelpSlipAutoEnvRowAccSeq',
//   database 'EVDM'" — 2026-07-26엔 성공했으나 2026-07-29 재실행 시 거부, §12 말미 "부기(권한
//   회귀)" 및 oppAccSeq.probe.mjs 상단 주석 참조). 게이트를 열면 Step3(세금계산서)이 매 수주마다
//   이 EXEC에서 즉시 throw해 **전건 실패**하는 구조적 결함이었다.
// ★ 대체 가드: EXEC 대신 그 SP의 소스(§8.2)가 조회하는 원천 테이블을 **동일 조건으로 직접
//   SELECT**한다 — `_TACSlipKind`(PgmSeq=3569 → SlipKindNo)⋈`_TACSlipAutoEnv`⋈`_TACSlipAutoEnvRow`
//   (`IsAnti=1`=상대계정)⋈`_TDAAccount`(`SMAccType<>4002009`=부가세계정 제외). 이 4개 테이블은
//   SP를 거치지 않는 순수 SELECT이므로 EXECUTE 권한과 무관하고, `oppAccSeq.probe.mjs` §7~§11
//   (2026-07-29 추가)이 이미 이 권한 거부 상황에서 동일 계열 SELECT(§7-c/§8-a/§8-c 등)로 성공
//   재현한 바 있다. 반환 집합은 §8.2가 실측한 26종 후보(AccSeq 21/16/29/23/19/27/18/25/1477/1506/
//   1508/1524/1594/1596/1600/960/1581/1512/1492~1498/699)와 동일 조건식이라 일치한다(§12.1이
//   같은 SlipKindNo='FrmSLBill2' 단일행 구조를 재확인).
// ★ 실패 정책(브리프 요구사항 2, 결정 (a) 채택 — 가드 스킵+경고, throw하지 않음): 아래
//   `resolveOppAccSeq` JSDoc "실패 정책" 항목 참조.

/** 대체 가드 — 코드도움 SP `_SCACodeHelpSlipAutoEnvRowAccSeq`(§8.2)의 소스 SQL을 EXEC 없이 동일
 * 조건으로 직접 SELECT 재현한다(2026-07-29 EXECUTE 권한 회수 대응, 위 모듈 헤더 주석 참조).
 * READ-ONLY(SELECT만, DML 0). 파라미터가 없다 — PgmSeq=3569/IsAnti=1/SMAccType 제외 조건은 이
 * 파이프라인이 언제나 3569(FrmSLBill2) 화면 하나만 재현하므로 SP 원문의 상수 그대로 리터럴
 * 고정한다(사용자 입력 경유 없음, 인젝션 표면 자체가 없다).
 * @param {import('mssql').ConnectionPool} pool
 * @returns {Promise<Set<number>>} 후보 AccSeq 집합(26종 실측, §8.2/§12.1)
 */
async function fetchOppAccSeqCandidates(pool) {
  const result = await pool.request().query(`
    SELECT DISTINCT C.AccSeq
      FROM _TACSlipKind AS A WITH (NOLOCK)
      JOIN _TACSlipAutoEnv AS B WITH (NOLOCK) ON B.SlipKindNo = A.SlipKindNo
      JOIN _TACSlipAutoEnvRow AS C WITH (NOLOCK)
        ON C.SlipAutoEnvSeq = B.SlipAutoEnvSeq AND C.IsAnti = 1
      JOIN _TDAAccount AS D WITH (NOLOCK)
        ON D.AccSeq = C.AccSeq AND D.SMAccType <> 4002009
     WHERE A.PgmSeq = 3569
  `);
  const rows = result.recordset ?? [];
  return new Set(rows.map((r) => Number(r.AccSeq)));
}

/**
 * OppAccSeq(상대계정) 해석 — 서버부. `resolveOppAccSeqPure`(순수 규칙)에 드리프트 가드(살아있는
 * 후보 집합)를 실어 넘긴다.
 *
 * ★ 캐싱(브리프 요구사항 3): 후보 집합은 배치(run) 전체에서 결과가 바뀌지 않는 마스터성 데이터다
 *   (계정과목 후보 목록) — 수주마다 조회하면 낭비다. **모듈 스코프 캐시는 쓰지 않는다** — Next.js가
 *   단일 프로세스로 dev/prod를 장시간 서빙하는 구조라(파일 상단 runInFlight 락 주석과 동일 근거)
 *   모듈 스코프에 캐시하면 계정 마스터가 실제로 바뀌었을 때(드문 이벤트지만 이 함수의 존재 이유
 *   자체가 그 변경 탐지) 프로세스 재기동 전까지 stale 값을 계속 신뢰하게 된다. 대신 호출자
 *   (`attemptStep3`/`runInvoiceStep`)가 만든 **run 스코프 캐시 객체**(`{validAccSeqSet?}`)를 여기서
 *   채워 넣고 재사용한다 — 한 run 안에서는 1회만 조회, run이 끝나면(참조가 버려지면) 캐시도 함께
 *   소멸해 다음 run은 항상 다시 최신 후보를 확인한다.
 *
 * ★ 실패 정책(브리프 요구사항 2 — 2026-07-29 결정, 정책 (a) 채택): 가드 조회(`fetchOppAccSeqCandidates`)
 *   자체가 실패하면(권한 거부·네트워크 순단 등) **가드를 스킵하고 경고 로그만 남긴 채 진행한다** —
 *   throw하지 않는다. 근거:
 *     1. 이 가드는 **값의 산출 원천이 아니라 보조 확인**이다. 실제 값은 `OPP_ACC_SEQ_BY_BIZ_UNIT`
 *        (slPartsAutoRunCodes.mjs, §8.6/§12 실측 맵)이 이미 산출하며, 가드는 그 값이 "여전히
 *        살아있는 후보 집합의 원소인가"만 재확인한다(계정 마스터 변경 드리프트 탐지).
 *     2. **1차 안전망(범위 이탈 차단)은 가드와 무관하게 항상 살아있다** — `resolveOppAccSeqPure`는
 *        BizUnit이 맵(12종, 782 population 실측 §12.4) 밖이면 가드 성공 여부와 무관하게 그대로
 *        throw한다(폴백 금지 유지, fail-loud). 782 파이프라인 population은 BizUnit=5(ATT) 단일값
 *        100%(40,253/40,253 예외 0, §12.4)이므로, 정상 운영에서 이 안전망이 실제로 잡아야 할
 *        범위 이탈은 사실상 항상 이 BizUnit 맵 체크가 먼저 막는다 — 드리프트 가드는 그 위에 얹는
 *        2차 방어선이다.
 *     3. 가드를 throw로 처리하면, 권한 회수 같은 **운영 환경 변화 한 번**이 782 population
 *        전건(§12.4 실측 40,253건 population)의 Step3을 영구히 차단한다 — 게이트는 사용자가 열 때만
 *        동작하므로 그 시점에 가드가 살아있다는 보장이 없고, 이 SP는 이미 한 번(2026-07-26→29)
 *        조용히 권한이 회수된 전례가 있다. 반대로 가드를 스킵하면 "드리프트 미탐지" 리스크만
 *        남는데, 이는 계정 마스터가 실제로 바뀌는(드문) 사건과 이 가드 조회가 동시에 실패하는
 *        (권한/네트워크) 사건이 **동시에** 일어나야만 실현되는 이중 저확률 사건이다.
 *     4. 잘못된 계정으로 계산서가 발행되면 회계 정정이 필요한 것은 사실이나, 그 위험은 "가드가
 *        없어서 잘못된 BizUnit이 통과"하는 경로(§8.6 폴백 금지로 이미 차단됨)에서 오는 것이지
 *        "가드 조회 자체가 실패"하는 경로에서 오지 않는다 — 이 함수가 산출하는 값은 가드가
 *        있든 없든 `OPP_ACC_SEQ_BY_BIZ_UNIT`의 실측값 그대로다.
 *   실패는 `console.warn`으로 명확히 남겨 운영자가 인지할 수 있게 한다(무음 스킵 금지) — 반복
 *   경고를 피하려고 실패도 `undefined`가 아닌 `null`로 캐시해 같은 run 안에서는 1회만 재시도한다.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {{bizUnit:number|string, umBillKind:number|string}} args
 * @param {{validAccSeqSet?: Set<number>|null}} [cache] run 스코프 캐시(호출자 소유, 없으면 이 호출
 *   1회성 캐시로 동작 — 매번 새 객체를 넘기면 사실상 캐싱 없이 매번 조회한다). 가드 조회가 실패하면
 *   `null`이 채워져 그 run 안에서는 재시도 없이 계속 스킵된다(`undefined`와 구분).
 * @returns {Promise<number>} OppAccSeq
 * @throws {Error} BizUnit 미매핑(폴백 금지) 또는 가드 조회 성공 시 드리프트 발견(resolveOppAccSeqPure)
 *   — 가드 조회 자체의 실패는 throw하지 않는다(위 실패 정책 참조).
 */
export async function resolveOppAccSeq(pool, { bizUnit, umBillKind }, cache = {}) {
  if (cache.validAccSeqSet === undefined) {
    try {
      cache.validAccSeqSet = await fetchOppAccSeqCandidates(pool);
    } catch (e) {
      // 실패 정책 (a) — 위 JSDoc 참조: 가드 실패가 파이프라인 전체(782 population)를 죽이면 안 된다.
      // 경고만 남기고 가드를 스킵(null)한 채 resolveOppAccSeqPure의 BizUnit 맵 체크(1차 안전망)만으로
      // 계속 진행한다. null로 캐시해 같은 run의 나머지 수주에서 재시도(재실패)를 반복하지 않는다.
      console.warn(
        '[sl-parts-auto] OppAccSeq 드리프트 가드 조회 실패 — 가드를 스킵하고 BizUnit 맵 값으로 진행합니다'
        + '(정책 (a), resolveOppAccSeq JSDoc 참조):',
        e?.message || e,
      );
      cache.validAccSeqSet = null;
    }
  }
  return resolveOppAccSeqPure(bizUnit, umBillKind, cache.validAccSeqSet);
}

// ─── Task 5 — run API 게이트 + 파이프라인 오케스트레이터 ──────────────────────

/**
 * Task 5 자체 쓰기 게이트. **엔진 게이트 `INVOICE_WRITE_ENABLED`(ksXmlWrite.mjs)와는 별개** —
 * 그쪽은 `/sl-invoice`용으로 이미 운영 개방(2026-07-20)돼 있어 방어층으로 세지 않는다
 * (플랜 Task5 스텝3 ⚠정직성 주석). 이 파이프라인의 실방어는 이 게이트다.
 * 기본 미설정(undefined) = OFF. 정확히 문자열 `'true'`일 때만 ON.
 */
export function isPartsAutoInvoiceWriteEnabled() {
  return process.env.SL_PARTS_AUTO_WRITE_INVOICE === 'true';
}

/**
 * [Phase 3 Task 3] 출고확정 실행기(`execInvoiceDelvCfmChain`, ksXmlWrite.mjs) 전용 게이트 —
 * `isPartsAutoInvoiceWriteEnabled`와 동일 패턴(엔진 게이트 `isInvoiceWriteEnabled`와는 별개,
 * 이 파이프라인의 실방어층). 기본 미설정(undefined) = OFF. 정확히 문자열 `'true'`일 때만 ON.
 */
export function isPartsAutoDelvWriteEnabled() {
  return process.env.SL_PARTS_AUTO_WRITE_DELV === 'true';
}

/**
 * [Phase 4 Task 3] 세금계산서 저장/원복 실행기(`execBillSaveChain`/`execBillDeleteChain`, ksXmlWrite.mjs)
 * 전용 게이트 — `isPartsAutoInvoiceWriteEnabled`/`isPartsAutoDelvWriteEnabled`와 동일 패턴(엔진 게이트와는
 * 별개, 이 파이프라인의 실방어층). 기본 미설정(undefined) = OFF. 정확히 문자열 `'true'`일 때만 ON.
 */
export function isPartsAutoBillWriteEnabled() {
  return process.env.SL_PARTS_AUTO_WRITE_BILL === 'true';
}

// ─── [Phase 3 최종리뷰 Important I-1] run API 동시 실행 락 ───────────────────────
//
// 두 요청이 동시에 같은 대상(orderSeqs)을 실행하면 서로 다른 InvoiceSeq로 거래명세서 2건이
// 생성되어 재고가 이중 차감될 위험이 있다. 모듈 스코프 boolean 플래그로 막는다 — Next.js가
// 단일 프로세스로 dev/prod를 서빙하는 이 구조에서는 유효하다(멀티 프로세스/멀티 인스턴스
// 배포로 바뀌면 재검토 필요, 그때는 DB 어드바이저리 락 등으로 승격해야 한다).
//
// ⚠ 락은 이 함수들(호출부=API 레이어, `pages/api/sl-parts-auto/run.ts`)이 소유한다 —
//   `runInvoiceStep` 자신은 이 락을 알지도 건드리지도 않는다. `runInvoiceStep`에 락을 걸면
//   이 함수를 직접 호출하는 스모크/하네스 스크립트(`lib/__smoke__/...`)까지 막혀버리는데,
//   그쪽은 이미 절차상 단일 실행이 통제되어 있어(동시 기동 금지 규칙) 이 락이 불필요하다
//   — API 레이어에만 방어를 두어 과잉 결합을 피한다.
// ⚠ `tryAcquireRunLock`/`releaseRunLock`는 순수 동기 함수다(await 없음) — Node.js 단일
//   스레드 이벤트 루프에서 두 요청이 "동시에" 도착해도 각 요청의 이 체크-후-세팅은 원자적으로
//   실행되어(둘 사이에 await로 인한 컨텍스트 스위치가 끼어들 수 없음) 레이스 윈도우가 없다.

let runInFlight = false;

/**
 * 락 획득 시도. 이미 다른 실행이 진행 중이면 획득하지 않고 `false`를 반환한다(호출자는 즉시
 * 409 BUSY로 응답해야 한다). 획득에 성공(`true`)하면 호출자는 **반드시** try/finally로
 * `releaseRunLock`을 호출해야 한다 — 그렇지 않으면 락이 영구히 잠긴 채로 남는다.
 * @returns {boolean} true=락 획득 성공(반드시 해제 필요), false=이미 실행 중(획득 실패)
 */
export function tryAcquireRunLock() {
  if (runInFlight) return false;
  runInFlight = true;
  return true;
}

/**
 * 락 해제. 멱등적 — 이미 해제된 상태에서 호출해도 안전하게 무해(false→false)하다. 호출자는
 * 성공/실패/예외 어느 경로든 항상 이 함수를 호출해야 한다(try/finally).
 */
export function releaseRunLock() {
  runInFlight = false;
}

/** 테스트 전용 — 현재 락 보유 상태 조회(프로덕션 판정 로직에서는 쓰지 않는다). */
export function isRunLocked() {
  return runInFlight;
}

/**
 * [Phase 3 Task 4] resume 판정 배치 조회 — 백로그 그룹이 소실된(잔량 0) 수주 중 **미출고 명세서를
 * 보유**한 건을 ERP 역추적으로 찾는다. 이력 테이블(EVDM_TSLPartsAutoRun*)은 기록일 뿐 판정 근거가
 * 아니다(브리프 Global Constraints) — 매 호출 `_TComSourceDaily`/`_TSLInvoice`를 직접 재조회한다.
 *
 * 산식: `_TComSourceDaily`(FromTableSeq=19 수주라인 → ToTableSeq=18 명세서라인)를 (OrderSeq,
 * InvoiceSeq) 단위로 묶어 `SUM(ADD_DEL) > 0`(부호형 append-only 이력 — 취소분 상쇄 후에도 유효링크가
 * 남아있는지)인 쌍만 채택하고, 그 InvoiceSeq가 `_TSLInvoice.IsDelvCfm='0'`(아직 출고확정 전)인
 * 것만 후보로 삼는다 — `queryBacklog`(slPartsAuto.mjs)의 D18 CTE와 동일 원천·동일 가중 원칙
 * (ref_sourcedaily_add_del_weighting), 다만 이쪽은 라인(FromSerl) 단위가 아니라 **주문 단위로
 * InvoiceSeq를 역추적**하는 것이 목적이라 GROUP BY 키가 다르다.
 *
 * 한 수주에 유효·미확정 명세서가 여럿이면(이례적 — 데이터 정합 문제 또는 과거 부분출고 잔재)
 * InvoiceSeq 최댓값(가장 최근 생성분) 1건만 채택한다(ROW_NUMBER — OFFSET/FETCH 금지, EVDM
 * 호환성100/SQL2008 제약, specPrep.mjs 선례와 동일 근거).
 *
 * ⚠ `export`는 유닛테스트 노출용 — 오케스트레이터(`runInvoiceStep`) 자신 외에는 이 함수를 직접
 *   호출하는 프로덕션 경로가 없다(run.ts는 이 함수를 모른다, 단일 진입점 유지).
 * @param {import('mssql').ConnectionPool} pool
 * @param {number[]} orderSeqList 백로그 그룹이 없는 수주 목록(호출자가 사전 필터링)
 * @returns {Promise<Map<number, {invoiceSeq:number, invoiceNo:string|null}>>} OrderSeq → resume 대상
 */
export async function queryResumeCandidates(pool, orderSeqList) {
  // ★ SQL 인젝션 가드 — queryAvailStock(slPartsAuto.mjs)의 excludeLines 검증과 동일 원칙: 문자열
  //   보간 전에 정수 여부를 코드로 강제한다. 호출자가 이미 검증했더라도 이 함수 자신도 신뢰하지 않는다.
  const ids = (orderSeqList ?? [])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0) return new Map();

  const valuesSql = ids.map((n) => `(${n})`).join(',');
  const r = await pool.request().query(`
    WITH ResumeOrders (OrderSeq) AS (
      SELECT * FROM (VALUES ${valuesSql}) AS V(OrderSeq)
    ),
    ResumeLink AS (   -- 직결 19 -> 18, 수주 단위 유효 링크(★ ADD_DEL 가중 필수)
      SELECT S.FromSeq AS OrderSeq, S.ToSeq AS InvoiceSeq, SUM(S.ADD_DEL) AS SumAddDel
        FROM _TComSourceDaily S WITH (NOLOCK)
        JOIN ResumeOrders R ON R.OrderSeq = S.FromSeq
       WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 18
       GROUP BY S.FromSeq, S.ToSeq
      HAVING SUM(S.ADD_DEL) > 0
    ),
    Ranked AS (
      SELECT L.OrderSeq, L.InvoiceSeq, I.InvoiceNo,
             ROW_NUMBER() OVER (PARTITION BY L.OrderSeq ORDER BY L.InvoiceSeq DESC) AS rn
        FROM ResumeLink L
        JOIN _TSLInvoice I WITH (NOLOCK)
          ON I.CompanySeq = 1 AND I.InvoiceSeq = L.InvoiceSeq
       WHERE I.IsDelvCfm = '0'
    )
    SELECT OrderSeq, InvoiceSeq, InvoiceNo FROM Ranked WHERE rn = 1
  `);

  const map = new Map();
  for (const row of r.recordset ?? []) {
    map.set(Number(row.OrderSeq), { invoiceSeq: Number(row.InvoiceSeq), invoiceNo: row.InvoiceNo ?? null });
  }
  return map;
}

/**
 * [Phase 3 Task 4] Step 2(출고확정) 시도 — Step 1(명세서)과 **독립된 게이트**
 * (`isPartsAutoDelvWriteEnabled`/`SL_PARTS_AUTO_WRITE_DELV`)로 판정한다. 부분 게이트 개방을
 * 지원해야 하므로(DELV만 ON인 상태에서 resume 건만 Step2를 태울 수 있어야 함) run.ts의 상위
 * "전 게이트 OFF→403" 판정과 별개로 이 함수 자신이 DELV 게이트를 직접 확인한다 — `runInvoiceStep`
 * JSDoc의 "게이트 재확인 안 함" 원칙은 Step1(INVOICE)에 한해 유효하고, 이 함수는 그 원칙의 의도적
 * 예외다(두 스텝이 서로 다른 게이트로 독립 통제되는 이상 오케스트레이터가 직접 판정할 수밖에 없다).
 *
 * ⚠ 이 함수는 절대 throw하지 않는다(내부에서 전부 흡수) — 호출자(runInvoiceStep)가 Step1 성공을
 *   이미 커밋(logStep 'O')한 뒤에 호출되므로, 여기서 예외가 새어나가면 상위 per-order catch가
 *   같은 수주에 대해 결과를 중복 push하고 failCnt를 이중 계상하게 된다(Step1 O + Step2 예외→F 중복).
 *
 * ⚠ [리뷰 반영 — 수정 2] `execInvoiceDelvCfmChain`이 `{ok:true}`를 반환한 시점(=출고확정 SP 체인이
 *   이미 commit됨)부터 이 호출의 결과는 **'O'로 확정**된다. 그 이후 `logStep('O')` 자체가 throw해도
 *   (DB 순간 단절 등) 그 실패를 커밋 실패와 혼동해 `'F'`로 되돌려 보고하면 안 된다 — 이미 출고확정된
 *   건을 'F'로 잘못 보고하면 호출자가 재시도해 이중 출고확정을 시도할 위험이 생긴다. 그래서 체인
 *   호출(및 그 실패 판정)과 O-로깅을 **별개의 try로 분리**한다: O-로깅 실패는 콘솔 경고로만 남기고
 *   결과는 그대로 O를 반환한다(이력행 자체가 비어있을 수는 있다 — 그러나 `queryResumeCandidates`의
 *   resume 재조회는 이 로그 테이블이 아니라 `_TComSourceDaily`/`_TSLInvoice.IsDelvCfm`을 직접
 *   재조회하므로 정합성은 무손상이다).
 *
 * ⚠ `export`는 유닛테스트 노출용(위 `queryResumeCandidates`와 동일 원칙) — 프로덕션에서는
 *   `runInvoiceStep` 내부에서만 호출된다.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{runSeq:number, orderSeq:number, invoiceSeq:number, invoiceNo?:string|null, userSeq:number}} args
 * @returns {Promise<{step:2, status:('O'|'F'|'S'), invoiceSeq:number, invoiceNo?:string|null, reason?:string}>}
 */
export async function attemptStep2(pool, {
  runSeq, orderSeq, invoiceSeq, invoiceNo = null, userSeq,
}) {
  if (!isPartsAutoDelvWriteEnabled()) {
    const reason = '게이트 비활성 (SL_PARTS_AUTO_WRITE_DELV)';
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 2, status: 'S', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // 이력 기록 실패는 무시 — Step2 판정 자체(S)는 그대로 반환(호출자에게 정확한 결과 전달 우선).
    }
    return {
      step: 2, status: 'S', invoiceSeq, invoiceNo, reason,
    };
  }

  let chain;
  try {
    chain = await execInvoiceDelvCfmChain(pool, { invoiceSeq, workingTag: 'A' }, userSeq);
  } catch (e) {
    // 체인 호출 자체가 throw — commit 여부가 불확실한 게 아니라 애초에 chain.ok 판정에 도달하지
    // 못했으므로(예: SMSalesCrtKind 범위밖 가드, 인자 검증 실패) 'F'가 정확하다.
    const reason = e?.message || String(e);
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 2, status: 'F', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // logStep 자체 실패 — 이 수주의 Step2는 이력 미기록이지만 반환값(F)은 정확히 유지.
    }
    return {
      step: 2, status: 'F', invoiceSeq, invoiceNo, reason,
    };
  }

  if (!chain.ok) {
    const reason = firstErrorMessage(chain.rows) || 'SP 거부(사유 미상)';
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 2, status: 'F', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // logStep 자체 실패 — 이 수주의 Step2는 이력 미기록이지만 반환값(F)은 정확히 유지.
    }
    return {
      step: 2, status: 'F', invoiceSeq, invoiceNo, reason,
    };
  }

  // 커밋 성공(chain.ok===true) — 위 JSDoc 참조: 이 시점부터 결과는 'O'로 확정되고, 아래 logStep
  // 실패는 그 확정을 뒤집지 않는다(콘솔 경고만 남기고 O를 그대로 반환).
  try {
    await logStep(pool, {
      runSeq, orderSeq, step: 2, status: 'O', invoiceSeq, invoiceNo,
    });
  } catch (logErr) {
    console.warn('[sl-parts-auto] Step2 O 커밋 후 logStep 실패 — 이력 미기록이나 결과는 O 유지:', logErr);
  }
  return { step: 2, status: 'O', invoiceSeq, invoiceNo };
}

/**
 * [Phase 4 Task 4] Step3(세금계산서) resume 판정 배치 조회 — 백로그 그룹이 소실된 수주 중 **출고확정은
 * 끝났으나(IsDelvCfm='1') 계산서가 아직 없는** 건을 ERP 역추적으로 찾는다. `queryResumeCandidates`
 * (Step2 resume, IsDelvCfm='0' 대상)와 대칭이나 반대 출고상태를 겨냥한다 — 두 함수는 상호배타적
 * 후보 집합을 반환한다(한 InvoiceSeq의 IsDelvCfm은 '0' 아니면 '1' 둘 중 하나).
 *
 * 산식: `_TComSourceDaily`(FromTableSeq=19 수주라인 → ToTableSeq=18 명세서라인)를 (OrderSeq,
 * InvoiceSeq) 단위로 묶어 `SUM(ADD_DEL) > 0`인 쌍만 채택(queryResumeCandidates와 동일 원칙,
 * ref_sourcedaily_add_del_weighting) — **이 가중은 SourceDaily 조회에만 적용**한다. 그 InvoiceSeq가
 * `_TSLInvoice.IsDelvCfm='1'`이고 계산서가 아직 없는(=`_TSLSalesBillRelation`에 연결이 없는) 것만
 * 후보로 삼는다. `_TSLSalesBillRelation`은 **실테이블**이라 ADD_DEL 가중이 필요 없다(EXISTS만으로
 * 충분) — invoice_to_bill_jump.md §7.2가 이미 확립한 "18→20 SourceDaily → 살아있는 `_TSLSales` JOIN
 * → `_TSLSalesBillRelation`" 판별과 동형(고아 SourceDaily 오탐 방지, `_assertNoExistingSalesLink`와
 * 동일 18→20 경유 확인 — ksXmlWrite.mjs).
 *
 * 한 수주에 유효·미청구 명세서가 여럿이면 InvoiceSeq 최댓값(가장 최근 생성분) 1건만 채택한다
 * (ROW_NUMBER — OFFSET/FETCH 금지, queryResumeCandidates와 동일 근거).
 *
 * ⚠ `export`는 유닛테스트 노출용 — `runInvoiceStep` 내부에서만 프로덕션 호출된다.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number[]} orderSeqList 백로그 그룹이 없는 수주 목록(호출자가 사전 필터링)
 * @returns {Promise<Map<number, {invoiceSeq:number, invoiceNo:string|null}>>} OrderSeq → Step3 resume 대상
 */
export async function queryBillResumeCandidates(pool, orderSeqList) {
  const ids = (orderSeqList ?? [])
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (ids.length === 0) return new Map();

  const valuesSql = ids.map((n) => `(${n})`).join(',');
  const r = await pool.request().query(`
    WITH ResumeOrders (OrderSeq) AS (
      SELECT * FROM (VALUES ${valuesSql}) AS V(OrderSeq)
    ),
    ResumeLink AS (   -- 직결 19 -> 18, 수주 단위 유효 링크(★ ADD_DEL 가중 — SourceDaily 조회에만 적용)
      SELECT S.FromSeq AS OrderSeq, S.ToSeq AS InvoiceSeq, SUM(S.ADD_DEL) AS SumAddDel
        FROM _TComSourceDaily S WITH (NOLOCK)
        JOIN ResumeOrders R ON R.OrderSeq = S.FromSeq
       WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 18
       GROUP BY S.FromSeq, S.ToSeq
      HAVING SUM(S.ADD_DEL) > 0
    ),
    Ranked AS (
      SELECT L.OrderSeq, L.InvoiceSeq, I.InvoiceNo,
             ROW_NUMBER() OVER (PARTITION BY L.OrderSeq ORDER BY L.InvoiceSeq DESC) AS rn
        FROM ResumeLink L
        JOIN _TSLInvoice I WITH (NOLOCK)
          ON I.CompanySeq = 1 AND I.InvoiceSeq = L.InvoiceSeq
       WHERE I.IsDelvCfm = '1'
         AND NOT EXISTS (   -- 계산서 미발행 — _TSLSalesBillRelation은 실테이블(ADD_DEL 가중 불필요)
           SELECT 1
             FROM _TCOMSourceDaily SD WITH (NOLOCK)
             JOIN _TSLSalesBillRelation REL WITH (NOLOCK)
               ON REL.CompanySeq = SD.CompanySeq AND REL.SalesSeq = SD.ToSeq
            WHERE SD.CompanySeq = 1 AND SD.FromTableSeq = 18 AND SD.ToTableSeq = 20
              AND SD.FromSeq = L.InvoiceSeq
         )
    )
    SELECT OrderSeq, InvoiceSeq, InvoiceNo FROM Ranked WHERE rn = 1
  `);

  const map = new Map();
  for (const row of r.recordset ?? []) {
    map.set(Number(row.OrderSeq), { invoiceSeq: Number(row.InvoiceSeq), invoiceNo: row.InvoiceNo ?? null });
  }
  return map;
}

/**
 * [Phase 4 Task 4] Step3(세금계산서) 시도 — Step2(출고확정) 성공 직후 또는 Step3 resume(출고확정은
 * 끝났으나 계산서 미발행, `queryBillResumeCandidates`)에서 진입한다. 독립 게이트
 * (`isPartsAutoBillWriteEnabled`/`SL_PARTS_AUTO_WRITE_BILL`)로 판정 — attemptStep2와 동일한 부분개방
 * 원칙(3종 게이트 중 이 스텝 전용, run.ts는 3종 중 하나라도 ON이면 통과시키고 실제 스텝 판정은
 * 이 함수가 한다).
 *
 * ⚠ 이 함수는 절대 throw하지 않는다(attemptStep2와 동일 이유 — 호출자가 이미 Step1/Step2 결과를
 *   커밋한 뒤 호출되므로, 여기서 예외가 새어나가면 상위 per-order catch가 결과를 중복 push하고
 *   카운트를 이중 계상하게 된다).
 *
 * 흐름: `queryBillDraft`(m6 재현 — [Step 0 확장] 이제 items에 Sales 라인 보강 7필드
 * (ItemSeq/UnitSeq/STDUnitSeq/STDQty/WHSeq/LotNo/SerialNo) + `sourceLinks`(ord17 입력)를 함께 싣는다,
 * invoice_to_bill_jump.md §6/§7.1) → `applyBillDraftDefaults`(§6.2 파생확정 16필드: BillDate/
 * UMBillKind/Gwon/Ho/... 상수·파생값) → `resolveBillTypeAndEvid`(SMExpKind → SMBillType/EvidSeq 서버
 * 조회, svc 4517 재현) → **`resolveOppAccSeq`**(BizUnit×UMBillKind → OppAccSeq, §8 정정) →
 * `validateBillDraft`(_TSLBill/_TSLBillItem 필수 결측·금액 정합 검사) → (통과 시) `execBillSaveChain`.
 *
 * [Phase 4 마지막 블로커 정정 — 2026-07-26 재검증] `OppAccSeq`는 이제 이 함수가 채운다.
 *   invoice_to_bill_jump.md §6.3/§8.1의 예전 "③확인불가" 판정은 통제변수 오류였다(CustSeq/DeptSeq
 *   기준 — DeptSeq+CustSeq 조합도 99.4%뿐, 100% 아님). 통제변수를 BizUnit×UMBillKind로 바꾸면
 *   완전 결정론이다(라이브 재확인: 최근3개월 내수 1,997건, 24그룹 전원 위반 0 — 대조군 CustSeq
 *   단독은 772그룹 중 20그룹 위반). 규칙 자체(`resolveOppAccSeqPure`)는 UMBillKind=8027011(유상사급)
 *   → 1581 고정(§8.3, 142/142) / 그 외 → BizUnit별 실측 맵. **폴백 금지** — BizUnit이 맵에 없으면
 *   (미관측 사업부문) `resolveOppAccSeq`가 throw하고, 이 함수의 기존 try/catch가 그대로 받아 이
 *   수주를 'F'(사유에 throw 메시지 그대로 노출)로 남긴다. [2026-07-29 갱신] 드리프트 가드(살아있는
 *   후보 집합 조회) 자체가 실패하는 것은 별개다 — 그 경우 `resolveOppAccSeq`는 throw하지 않고
 *   가드만 스킵한 채 BizUnit 맵 값을 그대로 반환한다(정책 (a), `resolveOppAccSeq` JSDoc "실패 정책"
 *   참조) — 이 함수 입장에서는 평소와 동일하게 값이 채워져 돌아올 뿐이다. 그 외 로직 변경 없음
 *   (브리프 요구사항 2, 새 분기 불필요).
 * ⚠ caller-required 경로(호출자가 이미 OppAccSeq를 공급하면 그 값 우선)는 **제거했다** — 이
 *   파이프라인의 유일한 draft 공급원 `mapInvoiceToBillDraft`(slPartsAutoRunCodes.mjs)가
 *   `BILL_HEADER_MISSING_KEYS`(OppAccSeq 포함)를 **무조건** null로 덮어쓰므로(그 SP는 애초에
 *   OppAccSeq를 방출하지 않는다, §2.3), "이미 값이 있으면 존중"할 대상 자체가 이 호출 경로에는
 *   결코 존재하지 않는다 — 죽은 분기를 남겨 테스트 불가능한 코드를 늘리지 않는다(golden principle
 *   "필요한 만큼만" — 존재하지 않는 caller를 위한 추측성 일반화 금지). `execBillSaveChain`의
 *   caller-required 가드(§6.3, header.OppAccSeq가 유효한 양의 정수가 아니면 throw) 자체는 그대로
 *   최종 방어선으로 남아있다 — 이 함수가 항상 유효한 값을 채워 넘기므로 정상 경로에서는 그 가드가
 *   발화하지 않을 뿐이다. 향후 이 파이프라인에 실제 UI/caller가 생겨 OppAccSeq를 직접 공급하는
 *   경로가 추가되면, 그때 이 함수에 override 분기를 다시 추가하고 그 경로를 실제로 테스트한다.
 * ⚠ `oppAccSeqCache`(3번째 인자, 선택) — 드리프트 가드 조회 결과 캐시. 브리프 요구사항 3: run
 *   스코프로 재사용해야 한다(수주마다 조회하면 낭비). 이 파라미터를 생략하면 이 호출 1회성 캐시
 *   객체(`{}`)로 동작해 정확성에는 영향이 없다 — `runInvoiceStep`은 배치 시작 시 만든 캐시 객체
 *   하나를 이 함수의 모든 호출(대상 경로/Step2 resume 경로/Step3 단독 resume 경로)에 동일하게
 *   넘겨 실제로 run당 1회만 조회되게 한다(resolveOppAccSeq JSDoc — 모듈 스코프 캐시를 쓰지 않는
 *   이유도 그쪽 참조: 계정 마스터 변경 드리프트 탐지가 이 함수의 존재 이유라 프로세스 장기 캐시는
 *   위험하다). 가드 조회가 실패하면 이 캐시엔 `null`이 채워진다(스킵 확정, resolveOppAccSeq
 *   "실패 정책" 참조) — run 안의 나머지 호출도 동일하게 가드 없이 진행한다.
 *
 * [P3 Task4 안전패턴 승계] 체인 성공(commit) 이후 logStep 실패는 결과를 'F'로 되돌리지 않는다 — O
 *   확정 후 별도 try로 분리(attemptStep2/Step1 O-로깅과 동일 구조, 같은 파일 선례).
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {{runSeq:number, orderSeq:number, invoiceSeq:number, invoiceNo?:string|null, userSeq:number,
 *   oppAccSeqCache?: {validAccSeqSet?: Set<number>}}} args
 * @returns {Promise<{step:3, status:('O'|'F'|'S'), invoiceSeq:number, invoiceNo?:string|null,
 *   billSeq?:number, billNo?:string, reason?:string}>}
 */
export async function attemptStep3(pool, {
  runSeq, orderSeq, invoiceSeq, invoiceNo = null, userSeq, oppAccSeqCache = {},
}) {
  if (!isPartsAutoBillWriteEnabled()) {
    const reason = '게이트 비활성 (SL_PARTS_AUTO_WRITE_BILL)';
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 3, status: 'S', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // 이력 기록 실패는 무시 — Step3 판정 자체(S)는 그대로 반환.
    }
    return {
      step: 3, status: 'S', invoiceSeq, invoiceNo, reason,
    };
  }

  let draft;
  try {
    const raw = await queryBillDraft(pool, invoiceSeq);
    const applied = applyBillDraftDefaults(raw.header, raw.items);
    const { smBillType, evidSeq } = await resolveBillTypeAndEvid(pool, applied.header.SMExpKind);
    // [Phase 4 마지막 블로커 정정] applied.header.OppAccSeq는 이 경로에서 항상 null이다(위 JSDoc
    // "caller-required 경로 제거" 참조) — 매번 새로 해석한다.
    const oppAccSeq = await resolveOppAccSeq(
      pool,
      { bizUnit: applied.header.BizUnit, umBillKind: applied.header.UMBillKind },
      oppAccSeqCache,
    );
    const header = {
      ...applied.header, SMBillType: smBillType, EvidSeq: evidSeq, OppAccSeq: oppAccSeq,
    };
    const v = validateBillDraft({ header, items: applied.items });
    if (!v.ok) {
      try {
        await logStep(pool, {
          runSeq, orderSeq, step: 3, status: 'F', invoiceSeq, invoiceNo, errMsg: v.reason,
        });
      } catch {
        // 이력 기록 실패는 무시.
      }
      return {
        step: 3, status: 'F', invoiceSeq, invoiceNo, reason: v.reason,
      };
    }
    draft = { header, items: applied.items, sourceLinks: raw.sourceLinks };
  } catch (e) {
    // draft 조회/파생값 서버조회/validateBillDraft 어느 단계든 실패 — 트랜잭션에 도달하지 못했으므로 'F'.
    const reason = e?.message || String(e);
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 3, status: 'F', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // 이력 기록 실패는 무시.
    }
    return {
      step: 3, status: 'F', invoiceSeq, invoiceNo, reason,
    };
  }

  let chain;
  try {
    chain = await execBillSaveChain(
      pool,
      { header: draft.header, items: draft.items },
      userSeq,
      { sourceLinks: draft.sourceLinks },
    );
  } catch (e) {
    // execBillSaveChain 자체가 throw(OppAccSeq 가드/assertSalesItemLineFields/중복링크 가드/채번
    // 실패 등) — 트랜잭션 commit 여부가 불확실한 게 아니라 애초에 chain.ok 판정에 도달하지 못했다.
    const reason = e?.message || String(e);
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 3, status: 'F', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // 이력 기록 실패는 무시.
    }
    return {
      step: 3, status: 'F', invoiceSeq, invoiceNo, reason,
    };
  }

  if (!chain.ok) {
    const reason = firstErrorMessage(chain.rows) || 'SP 거부(사유 미상)';
    try {
      await logStep(pool, {
        runSeq, orderSeq, step: 3, status: 'F', invoiceSeq, invoiceNo, errMsg: reason,
      });
    } catch {
      // 이력 기록 실패는 무시.
    }
    return {
      step: 3, status: 'F', invoiceSeq, invoiceNo, reason,
    };
  }

  // 커밋 성공(chain.ok===true) — 이 시점부터 결과는 'O'로 확정되고, 아래 logStep 실패는 그 확정을
  // 뒤집지 않는다(attemptStep2/Step1 O-로깅과 동형 — 위 JSDoc [P3 Task4 안전패턴 승계] 참조).
  try {
    await logStep(pool, {
      runSeq, orderSeq, step: 3, status: 'O', invoiceSeq, invoiceNo, billSeq: chain.billSeq, billNo: chain.billNo,
    });
  } catch (logErr) {
    console.warn('[sl-parts-auto] Step3 O 커밋 후 logStep 실패 — 이력 미기록이나 결과는 O 유지:', logErr);
  }
  return {
    step: 3, status: 'O', invoiceSeq, invoiceNo, billSeq: chain.billSeq, billNo: chain.billNo,
  };
}

/** orderSeqList 입력 가드 — 라이브러리 경계에서도 fail-loud(logStep의 positiveInt 관례와 동형). */
function assertPositiveIntArray(arr, label) {
  if (!Array.isArray(arr) || arr.length === 0) {
    throw new Error(`${label}는 비어있지 않은 배열이어야 합니다`);
  }
  for (const v of arr) {
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) {
      throw new Error(`${label}에 유효하지 않은 값이 있습니다: ${JSON.stringify(v)}`);
    }
  }
}

/**
 * 파이프라인 오케스트레이터 — 선택 수주 목록 → 거래명세서 일괄 생성(1수주=1명세서) → 출고확정.
 * ⚠ 세션/입력정형화(양의정수·상한·중복제거)는 호출자(`pages/api/sl-parts-auto/run.ts`)의 책임이다.
 * ⚠ [Phase 3 Task 4 변경] 게이트 재확인 원칙 — run.ts는 이제 "INVOICE/DELV 중 하나라도 ON"이면
 *   이 함수를 호출한다(둘 다 OFF일 때만 403으로 막는다). 그래서 **이 함수 자신이 스텝별 게이트를
 *   직접 판정**한다(`isPartsAutoInvoiceWriteEnabled`→Step1, `isPartsAutoDelvWriteEnabled`→Step2,
 *   `attemptStep2` 내부) — Phase 2 당시의 "단일 진실 공급원(run.ts)에서만 게이트 판정" 원칙은 단일
 *   게이트 시절의 설계였고, 두 스텝이 서로 다른 게이트로 독립 통제되는 지금은 이 함수만이 "이
 *   수주가 지금 어느 스텝에 있는지" 알기 때문에 스텝 단위 판정을 이관받을 수밖에 없다. run.ts의
 *   상위 판정("적어도 하나는 ON")과 이 함수의 하위 판정("이 스텝의 게이트는 ON인가")은 서로 다른
 *   질문이라 드리프트 위험이 없다(포함 관계 — 상위가 거짓이면 이 함수 자체가 호출되지 않는다).
 *
 * 흐름(플랜 Task5, [Phase 3 Task 4] Step2 통합 + [Phase 4 Task 4] Step3 통합 반영):
 *  1. `queryTargets`+`groupOrders`로 **지금 이 순간** 재조회 — 클라가 보낸 판정/수량/단가는 전부
 *     불신하고 서버가 재산출한다. + `queryResumeCandidates`(Step2 resume, IsDelvCfm='0')/
 *     `queryBillResumeCandidates`(Step3 resume, IsDelvCfm='1'&계산서 미발행)로 그룹 소실 수주의
 *     미완결 건을 ERP 역추적(배치 각 1회 조회, 상호배타적 후보 집합).
 *  2. 요청 수주 중:
 *     · 그룹은 있으나 badge≠'target' → `'S'`(SKIP, 판정 변경 — 예: 그 사이 재고부족으로 전환)
 *     · 그룹 자체가 없음(잔량 0) → Step1은 항상 `'R'`(RESUME-skip) 기록. 이어서 Step2 resume 후보가
 *       있으면(미출고 명세서 보유) `attemptStep2`(성공 시 곧바로 `attemptStep3`도 이어서 시도) —
 *       없고 Step3 resume 후보가 있으면(출고확정 완료·계산서 미발행) `attemptStep3`만 시도 — 둘 다
 *       없으면 "이미 처리/소진"으로 그대로 skip.
 *     · 대상 수주(badge='target') → Step1 게이트(`isPartsAutoInvoiceWriteEnabled`) OFF면 `'S'`로
 *       스킵(부분 게이트 개방 지원 — run.ts는 이제 INVOICE/DELV/BILL 3종 중 하나만 ON이어도
 *       통과시킨다). ON이면 `queryInvoiceDraft` → `validateDraft`(실패 F) → `precheckCredit`/
 *       `precheckMinPrice`(BLOCK 판정이면 F) → `execInvoiceCreateChain`(SP거부 F / 성공 O) → 성공
 *       시 `attemptStep2`로 Step2(출고확정, 게이트 `isPartsAutoDelvWriteEnabled` 독립 판정) 이어서
 *       시도 → Step2가 성공(O)하면 다시 `attemptStep3`로 Step3(계산서, 게이트
 *       `isPartsAutoBillWriteEnabled` 독립 판정)까지 이어서 시도.
 *  3. **한 수주의 실패·예외가 다음 수주 진행을 막지 않는다**(try/catch per order) — `attemptStep2`/
 *     `attemptStep3` 둘 다 자체적으로 예외를 흡수해 이 보장을 스텝 레벨까지 유지한다.
 *  4. 반환 `results[].steps`는 이 수주에서 실제 시도된 스텝만 담는다(1~3개). 최상위
 *     `status`/`invoiceSeq`/`invoiceNo`/`reason`은 **Step1 결과 그대로**(기존 클라이언트 하위호환 —
 *     `steps`는 Task5 신규 UI가 소비할 추가 필드일 뿐 기존 필드의 의미를 바꾸지 않는다).
 *     Ok/Fail/Skip 헤더 카운트(closeRun)도 종전처럼 Step1 결과 기준으로만 집계한다(Step2/Step3
 *     결과는 `steps[]`/RunItem Step=2/3 이력에서만 확인 — 헤더 카운트 의미를 이번 태스크에서
 *     바꾸지 않는다).
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {number[]} orderSeqList 처리 대상 수주(중복 제거는 호출자 책임)
 * @param {number} userSeq 로그인 사용자 — 이력 기록 + `execInvoiceCreateChain`/`execInvoiceDelvCfmChain`/`execBillSaveChain`의 LastUserSeq
 * @param {{months?: number}} [options] [Phase 2 최종 리뷰 지적 Important] 재조회(queryTargets) 시간창.
 *   UI(`pages/api/sl-parts-auto/targets.ts`)는 최대 36개월(MAX_MONTHS) 조회를 허용하는데, 이 재조회가
 *   `queryTargets`의 기본값(12개월)으로 고정돼 있으면 24개월 조회로 뽑은 대상(18개월 된 수주 포함)을
 *   진행할 때 재조회에서 그 수주 그룹이 통째로 사라져 `'R'`(이미처리)로 오분류·스킵된다(쓰기는
 *   안전하지만 정당한 작업 누락 + 감사로그 오인). **재조회창은 항상 UI 조회창 이상이어야 한다** —
 *   기본값을 UI의 최대 허용치(36개월)로 맞춰 호출자가 무엇을 넘겼든 항상 커버한다. 호출자
 *   (`run.ts`)가 특정 months를 알고 있으면 그대로 넘겨도 되지만(예: 항상 최댓값 사용), 생략 시에도
 *   안전하도록 기본값 자체를 36으로 둔다.
 * @returns {Promise<{runSeq:number, results:Array<{orderSeq:number, status:string, invoiceSeq?:number,
 *   invoiceNo?:string, reason?:string,
 *   steps:Array<{step:1|2|3, status:string, invoiceSeq?:number, invoiceNo?:string, billSeq?:number,
 *   billNo?:string, reason?:string}>}>}>}
 */
export async function runInvoiceStep(pool, orderSeqList, userSeq, { months = 36 } = {}) {
  assertPositiveIntArray(orderSeqList, 'orderSeqList');
  const uSeq = Number(userSeq);
  if (!Number.isInteger(uSeq) || uSeq <= 0) {
    throw new Error(`runInvoiceStep: userSeq가 유효하지 않습니다 (${userSeq})`);
  }

  const runSeq = await createRun(pool, { userSeq: uSeq, targetCnt: orderSeqList.length });

  // ★ 클라 판정/수량/단가 불신 — 요청 시점이 아니라 실행 시점 상태로 재조회(Global Constraints).
  // [Phase 2 최종 리뷰 지적 Important] months를 명시 전달 — 기본 12개월 고정이던 재조회창을 UI의
  // 최대 조회창(36개월)과 맞춘다(위 JSDoc 참조).
  const targetRows = await queryTargets(pool, { months });
  const groups = groupOrders(targetRows);
  const groupBySeq = new Map(groups.map((g) => [Number(g.orderSeq), g]));

  // [Phase 3 Task 4] resume 후보 배치 조회(그룹 소실 수주만) — per-order 루프 밖에서 1회.
  // 이 조회 자체가 실패해도 배치 전체를 막지 않는다(target 분기 수주는 이 결과와 무관하게 처리
  // 가능해야 한다) — 실패 시 빈 Map으로 폴백해 모든 그룹-소실 수주가 안전 기본값인 일반 'R'
  // (미출고 명세서 없음과 동일 취급)로 처리되게 한다.
  // [Phase 4 Task 4] billResumeMap(Step3 resume — 출고확정 완료·계산서 미발행) 추가. 두 조회는
  // 상호배타적 후보 집합(IsDelvCfm='0' vs '1')이라 순서 무관 — 하나가 실패해도 이미 성공한 다른
  // 하나는 그대로 유지된다(각자 개별 실패는 이 catch가 흡수, 아래 참조).
  let resumeMap = new Map();
  let billResumeMap = new Map();
  // [Phase 4 마지막 블로커 정정] OppAccSeq 드리프트 가드(fetchOppAccSeqCandidates) run 스코프 캐시 —
  // 이 배치의 모든 attemptStep3 호출(대상 경로/Step2 resume/Step3 단독 resume)이 동일 객체를
  // 공유해 run당 1회만 조회한다(attemptStep3/resolveOppAccSeq JSDoc 참조, 모듈 스코프 캐시는
  // 계정 마스터 변경 드리프트 탐지를 무력화하므로 의도적으로 쓰지 않는다). [2026-07-29] 조회가
  // 실패하면 resolveOppAccSeq가 이 캐시에 null을 채워 스킵을 기록한다(throw로 배치를 죽이지 않음).
  const oppAccSeqCache = {};
  try {
    const noGroupOrderSeqs = orderSeqList.map(Number).filter((s) => !groupBySeq.has(s));
    resumeMap = await queryResumeCandidates(pool, noGroupOrderSeqs);
    billResumeMap = await queryBillResumeCandidates(pool, noGroupOrderSeqs);
  } catch (e) {
    console.error('[sl-parts-auto] resume 후보 조회 실패 — 그룹 소실 수주는 전부 일반 R로 처리:', e);
  }

  const results = [];
  let okCnt = 0;
  let failCnt = 0;
  let skipCnt = 0;

  // [Phase 2 Task 5 리뷰 지적 Minor Fix 3] 세 분기(R/S/대상) 전부를 per-order try/catch로 감싼다.
  // 이전엔 대상(target) 경로만 try/catch였고 R/S의 `logStep` 호출은 밖에 있어, logStep 자체가
  // throw하면(예: DB 순간 단절) 배치 전체가 중단되고 아래 closeRun도 실행되지 않아 이력 헤더가
  // 고아(OkCnt/FailCnt/SkipCnt 영구 미확정)로 남았다. 지금은 어느 분기든 실패해도 그 수주만
  // 건너뛰고 다음 수주로 계속하며, closeRun은 finally에서 **항상** 호출된다(부분 실패라도 헤더
  // 카운트를 마감).
  //
  // logStep 자체가 실패한 수주는 별도 카운트가 없다(DDL은 Ok/Fail/Skip 3종뿐) — 판정 결과가 무엇이든
  // "정상 기록되지 않은 건"이므로 안전 쪽으로 failCnt에 편입한다(성공을 자칭하지 않는다).
  try {
    for (const rawOrderSeq of orderSeqList) {
      const orderSeq = Number(rawOrderSeq);
      const group = groupBySeq.get(orderSeq);

      try {
        if (!group) {
          // [Phase 3 Task 4] 그룹 소실(잔량 0) — 과거엔 항상 "이미 처리/소진"으로만 스킵했으나,
          // 이제 ERP 역추적(resumeMap)으로 미출고 명세서가 남아있는지 먼저 확인한다. Step1은
          // 어느 쪽이든 항상 'R'(RESUME-skip) — resume 후보가 있을 때만 이어서 Step2를 시도한다.
          const resume = resumeMap.get(orderSeq);
          if (!resume) {
            // [Phase 4 Task 4] Step2 resume 후보가 없으면, 출고확정은 이미 끝났으나 계산서가 아직
            // 없는(Step3 resume) 후보인지 마저 확인한다 — 두 Map은 상호배타적(IsDelvCfm 0 vs 1).
            const billResume = billResumeMap.get(orderSeq);
            if (!billResume) {
              const reason = '백로그 탈락(잔량 0) — 이미 처리되었거나 소진';
              await logStep(pool, { runSeq, orderSeq, step: 1, status: 'R', errMsg: reason });
              results.push({ orderSeq, status: 'R', reason, steps: [{ step: 1, status: 'R', reason }] });
              skipCnt += 1;
              continue;
            }

            const billReason = `계산서 미발행(출고확정 완료) — Step3 resume (InvoiceSeq=${billResume.invoiceSeq})`;
            await logStep(pool, {
              runSeq, orderSeq, step: 1, status: 'R', invoiceSeq: billResume.invoiceSeq, invoiceNo: billResume.invoiceNo, errMsg: billReason,
            });
            const billStep1Entry = {
              step: 1, status: 'R', invoiceSeq: billResume.invoiceSeq, invoiceNo: billResume.invoiceNo, reason: billReason,
            };
            const step3OnlyEntry = await attemptStep3(pool, {
              runSeq, orderSeq, invoiceSeq: billResume.invoiceSeq, invoiceNo: billResume.invoiceNo, userSeq: uSeq, oppAccSeqCache,
            });
            results.push({ orderSeq, status: 'R', reason: billReason, steps: [billStep1Entry, step3OnlyEntry] });
            skipCnt += 1;
            continue;
          }

          const reason = `미출고 명세서 보유 — Step2 resume (InvoiceSeq=${resume.invoiceSeq})`;
          await logStep(pool, {
            runSeq, orderSeq, step: 1, status: 'R', invoiceSeq: resume.invoiceSeq, invoiceNo: resume.invoiceNo, errMsg: reason,
          });
          const step1Entry = {
            step: 1, status: 'R', invoiceSeq: resume.invoiceSeq, invoiceNo: resume.invoiceNo, reason,
          };
          const step2Entry = await attemptStep2(pool, {
            runSeq, orderSeq, invoiceSeq: resume.invoiceSeq, invoiceNo: resume.invoiceNo, userSeq: uSeq,
          });
          const resumeSteps = [step1Entry, step2Entry];
          // [Phase 4 Task 4] Step2가 이 실행에서 실제로 성공(O)했으면 곧바로 Step3을 이어서 시도한다
          // (브리프: "Step 2 성공 직후" 진입 조건 — resume 경로도 예외 없이 적용).
          if (step2Entry.status === 'O') {
            const step3Entry = await attemptStep3(pool, {
              runSeq, orderSeq, invoiceSeq: step2Entry.invoiceSeq, invoiceNo: step2Entry.invoiceNo, userSeq: uSeq, oppAccSeqCache,
            });
            resumeSteps.push(step3Entry);
          }
          results.push({ orderSeq, status: 'R', reason, steps: resumeSteps });
          // ⚠ Ok/Fail/Skip 헤더 카운트는 종전처럼 Step1('R') 기준으로만 집계 — Step2/Step3 결과(O/F/S)는
          //   steps[]와 RunItem(Step=2/3) 이력에서만 확인한다(위 runInvoiceStep JSDoc 4번 참조).
          skipCnt += 1;
          continue;
        }

        if (group.badge !== 'target') {
          // group은 groupOrders()가 judgeOrderBadge()의 {badge, selectable, label}을 스프레드한
          // 것 — `badgeLabel`은 queryTargets 라인 레벨 필드일 뿐 그룹 객체엔 없다(리뷰 지적 Fix 2,
          // 이전엔 `group.badgeLabel`이 undefined라 사유가 "판정 변경: undefined"로 기록됐다).
          const reason = `판정 변경: ${group.label}`;
          await logStep(pool, { runSeq, orderSeq, step: 1, status: 'S', errMsg: reason });
          results.push({ orderSeq, status: 'S', reason, steps: [{ step: 1, status: 'S', reason }] });
          skipCnt += 1;
          continue;
        }

        // [Phase 3 Task 4] Step1 자체 게이트 — run.ts는 이제 "INVOICE/DELV 중 하나라도 ON"이면
        // 통과시키므로(부분 개방 지원), 이 수주(잔량>0, target)가 실제로 Step1을 시도할 수 있는지는
        // 여기서 다시 확인해야 한다(DELV만 ON인 상태일 수 있음).
        if (!isPartsAutoInvoiceWriteEnabled()) {
          const reason = '게이트 비활성 (SL_PARTS_AUTO_WRITE_INVOICE)';
          await logStep(pool, { runSeq, orderSeq, step: 1, status: 'S', errMsg: reason });
          results.push({ orderSeq, status: 'S', reason, steps: [{ step: 1, status: 'S', reason }] });
          skipCnt += 1;
          continue;
        }

        const draft = await queryInvoiceDraft(pool, orderSeq, group.lines);

        const v = validateDraft(draft);
        if (!v.ok) {
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: v.reason });
          results.push({ orderSeq, status: 'F', reason: v.reason, steps: [{ step: 1, status: 'F', reason: v.reason }] });
          failCnt += 1;
          continue;
        }

        const totalAmt = draft.items.reduce((s, it) => s + (Number(it.CurAmt) || 0), 0);
        const credit = await precheckCredit(pool, { header: draft.header, totalAmt });
        // "F 처리" 정책 = slPartsAutoRunCodes.mjs의 정본 순수함수 `precheckFailReason`
        // ([Phase 2 Task 5 리뷰 지적 정책 Fix 4] block뿐 아니라 warn도 F — 안전 기본값, 무인 배치엔
        // 확인할 사람이 없다. 완화 여부는 사용자 결정 — precheckFailReason 주석의 "정책 완화 지점"
        // 참조). isViolated 1차 게이트는 evaluatePrecheck(slInvoiceCodes.mjs 정본)가 그대로 낸다 —
        // 로직을 여기서 재구현하지 않는다(중복 판정 드리프트 방지).
        const creditReason = precheckFailReason(
          evaluatePrecheck(credit.isOverCredit, credit.procType),
          '여신한도 초과',
        );
        if (creditReason) {
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: creditReason });
          results.push({ orderSeq, status: 'F', reason: creditReason, steps: [{ step: 1, status: 'F', reason: creditReason }] });
          failCnt += 1;
          continue;
        }

        const minPrice = await precheckMinPrice(pool, {
          items: draft.items,
          currSeq: draft.header.CurrSeq,
          sourceSeq: draft.header.InvoiceSeq ?? 0, // 미채번 신규 — WRITE_HEADER_KEYS엔 InvoiceSeq가 없어 항상 0
        });
        const minPriceReason = precheckFailReason(
          evaluatePrecheck(minPrice.isMinPrice, minPrice.procType),
          '최저판매가 미달',
        );
        if (minPriceReason) {
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: minPriceReason });
          results.push({ orderSeq, status: 'F', reason: minPriceReason, steps: [{ step: 1, status: 'F', reason: minPriceReason }] });
          failCnt += 1;
          continue;
        }

        const chain = await execInvoiceCreateChain(
          pool,
          { header: draft.header, items: draft.items },
          uSeq,
          { sourceLinks: draft.sourceLinks },
        );
        if (!chain.ok) {
          const reason = firstErrorMessage(chain.rows) || 'SP 거부(사유 미상)';
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: reason });
          results.push({ orderSeq, status: 'F', reason, steps: [{ step: 1, status: 'F', reason }] });
          failCnt += 1;
          continue;
        }

        // [리뷰 반영 — 수정 2와 동일 원칙, Step1] 커밋 성공(chain.ok===true) 이후에는 결과가 'O'로
        // 확정된다. 이 지점 이후 logStep이 throw하면(예: DB 순간 단절) 바로 아래 per-order catch로
        // 새어나가 'F'로 재기록될 위험이 있었다 — 그러면 이미 생성된 명세서(chain.invoiceSeq)가 F
        // 결과에는 실리지 않아 유실되고, okCnt 대신 failCnt로 이중 계상되며, 뒤이은 attemptStep2도
        // 아예 시도되지 않는다(가장 치명적 — 출고확정을 시도해야 하는 건이 조용히 건너뛰어진다).
        // attemptStep2의 O-로깅과 동형으로 별도 try에 담아 실패를 콘솔 경고로만 남기고 O를 유지한다
        // (이력행 자체는 비어있을 수 있으나, resume 재조회는 이 로그 테이블이 아니라
        // `_TComSourceDaily`/`_TSLInvoice.IsDelvCfm` 직독이라 정합성은 무손상이다).
        try {
          await logStep(pool, {
            runSeq, orderSeq, status: 'O', invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo,
          });
        } catch (logErr) {
          console.warn('[sl-parts-auto] Step1 O 커밋 후 logStep 실패 — 이력 미기록이나 결과는 O 유지:', logErr);
        }
        const step1Entry = {
          step: 1, status: 'O', invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo,
        };
        okCnt += 1;

        // [Phase 3 Task 4] Step1 성공 직후 Step2(출고확정) 시도 — attemptStep2는 절대 throw하지
        // 않으므로(자체 흡수) 여기서 추가 try/catch 없이 안전하게 호출한다. Ok/Fail/Skip 헤더
        // 카운트는 Step1('O') 기준으로 이미 확정 — Step2 결과는 steps[]/RunItem에서만 확인한다.
        const step2Entry = await attemptStep2(pool, {
          runSeq, orderSeq, invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo, userSeq: uSeq,
        });
        const targetSteps = [step1Entry, step2Entry];
        // [Phase 4 Task 4] Step2가 이 실행에서 실제로 성공(O)했으면 곧바로 Step3(계산서) 시도 —
        // attemptStep3도 절대 throw하지 않는다(attemptStep2와 동일 원칙, 자체 흡수).
        if (step2Entry.status === 'O') {
          const step3Entry = await attemptStep3(pool, {
            runSeq, orderSeq, invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo, userSeq: uSeq, oppAccSeqCache,
          });
          targetSteps.push(step3Entry);
        }
        results.push({
          orderSeq, status: 'O', invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo,
          steps: targetSteps,
        });
      } catch (e) {
        // 한 수주의 예외(R/S 분기의 logStep 실패 포함, target 분기의 조회/사전통제/생성 실패 포함)가
        // 배치 전체를 막지 않는다 — 기록 시도 후(그마저 실패할 수 있으니 이것도 방어) 다음 수주로 계속.
        const reason = e?.message || String(e);
        results.push({ orderSeq, status: 'F', reason, steps: [{ step: 1, status: 'F', reason }] });
        failCnt += 1;
        try {
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: reason });
        } catch {
          // logStep 자체가 실패 — 이 수주는 이력 미기록이지만 배치는 계속하고 카운트는 이미 반영됨.
        }
      }
    }
  } finally {
    // ⚠ RESUME('R')는 skipCnt에 합산한다 — DDL(EVDM_TSLPartsAutoRun)엔 Ok/Fail/Skip 3종 카운트뿐이라
    //   넷째 컬럼을 만들지 않고 "처리되지 않은 건"이라는 공통점으로 SKIP에 편입한다(플랜 Task5 ⚠ 그대로).
    // [Phase 2 Task 5 리뷰 지적 Minor Fix 3] finally이므로 루프 중 어느 수주에서 예기치 못한 예외가
    // 터져도 closeRun은 항상 실행 — 이력 헤더가 고아로 남지 않는다.
    await closeRun(pool, { runSeq, okCnt, failCnt, skipCnt });
  }

  return { runSeq, results };
}
