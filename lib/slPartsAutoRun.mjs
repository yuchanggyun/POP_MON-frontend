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
} from './slPartsAutoRunCodes.mjs';
import { queryTargets } from './slPartsAuto.mjs';
import { groupOrders } from './slPartsAutoCodes.mjs';
import { precheckCredit, precheckMinPrice } from './slInvoice.mjs';
import { evaluatePrecheck } from './slInvoiceCodes.mjs';
import { execInvoiceCreateChain, firstErrorMessage } from './ksXmlWrite.mjs';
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
 * 파이프라인 오케스트레이터 — 선택 수주 목록 → 거래명세서 일괄 생성(1수주=1명세서).
 * ⚠ 게이트/세션/입력정형화(양의정수·상한·중복제거)는 호출자(`pages/api/sl-parts-auto/run.ts`)의
 *   책임이다. 이 함수는 **게이트가 이미 열려 있다는 전제**로 호출되며 자체 게이트 재확인은 하지
 *   않는다 — 단일 진실 공급원(run.ts)을 유지해 게이트 판정이 두 곳에서 드리프트하는 걸 막는다.
 *
 * 흐름(플랜 Task5):
 *  1. `queryTargets`+`groupOrders`로 **지금 이 순간** 재조회 — 클라가 보낸 판정/수량/단가는 전부
 *     불신하고 서버가 재산출한다.
 *  2. 요청 수주 중:
 *     · 그룹은 있으나 badge≠'target' → `'S'`(SKIP, 판정 변경 — 예: 그 사이 재고부족으로 전환)
 *     · 그룹 자체가 없음 → `'R'`(RESUME-skip). `queryBacklog`가 `remainQty>0` 라인만 방출하므로
 *       그룹 소실 = 이 수주의 모든 라인 잔량이 0이 됐다는 뜻(동시 실행/다른 경로로 이미 처리됐을
 *       가능성) — "대상이 아니었다"(S)가 아니라 "이미 끝났다"(R)로 구분한다.
 *  3. 대상 수주(badge='target')만: `queryInvoiceDraft` → `validateDraft`(실패 F) →
 *     `precheckCredit`/`precheckMinPrice`(BLOCK 판정이면 F) → `execInvoiceCreateChain`(SP거부 F /
 *     성공 O). **한 수주의 실패·예외가 다음 수주 진행을 막지 않는다**(try/catch per order).
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {number[]} orderSeqList 처리 대상 수주(중복 제거는 호출자 책임)
 * @param {number} userSeq 로그인 사용자 — 이력 기록 + `execInvoiceCreateChain`의 LastUserSeq
 * @param {{months?: number}} [options] [Phase 2 최종 리뷰 지적 Important] 재조회(queryTargets) 시간창.
 *   UI(`pages/api/sl-parts-auto/targets.ts`)는 최대 36개월(MAX_MONTHS) 조회를 허용하는데, 이 재조회가
 *   `queryTargets`의 기본값(12개월)으로 고정돼 있으면 24개월 조회로 뽑은 대상(18개월 된 수주 포함)을
 *   진행할 때 재조회에서 그 수주 그룹이 통째로 사라져 `'R'`(이미처리)로 오분류·스킵된다(쓰기는
 *   안전하지만 정당한 작업 누락 + 감사로그 오인). **재조회창은 항상 UI 조회창 이상이어야 한다** —
 *   기본값을 UI의 최대 허용치(36개월)로 맞춰 호출자가 무엇을 넘겼든 항상 커버한다. 호출자
 *   (`run.ts`)가 특정 months를 알고 있으면 그대로 넘겨도 되지만(예: 항상 최댓값 사용), 생략 시에도
 *   안전하도록 기본값 자체를 36으로 둔다.
 * @returns {Promise<{runSeq:number, results:Array<{orderSeq:number, status:string, invoiceSeq?:number, invoiceNo?:string, reason?:string}>}>}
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
          const reason = '백로그 탈락(잔량 0) — 이미 처리되었거나 소진';
          await logStep(pool, { runSeq, orderSeq, status: 'R', errMsg: reason });
          results.push({ orderSeq, status: 'R', reason });
          skipCnt += 1;
          continue;
        }

        if (group.badge !== 'target') {
          // group은 groupOrders()가 judgeOrderBadge()의 {badge, selectable, label}을 스프레드한
          // 것 — `badgeLabel`은 queryTargets 라인 레벨 필드일 뿐 그룹 객체엔 없다(리뷰 지적 Fix 2,
          // 이전엔 `group.badgeLabel`이 undefined라 사유가 "판정 변경: undefined"로 기록됐다).
          const reason = `판정 변경: ${group.label}`;
          await logStep(pool, { runSeq, orderSeq, status: 'S', errMsg: reason });
          results.push({ orderSeq, status: 'S', reason });
          skipCnt += 1;
          continue;
        }

        const draft = await queryInvoiceDraft(pool, orderSeq, group.lines);

        const v = validateDraft(draft);
        if (!v.ok) {
          await logStep(pool, { runSeq, orderSeq, status: 'F', errMsg: v.reason });
          results.push({ orderSeq, status: 'F', reason: v.reason });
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
          results.push({ orderSeq, status: 'F', reason: creditReason });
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
          results.push({ orderSeq, status: 'F', reason: minPriceReason });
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
          results.push({ orderSeq, status: 'F', reason });
          failCnt += 1;
          continue;
        }

        await logStep(pool, {
          runSeq, orderSeq, status: 'O', invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo,
        });
        results.push({ orderSeq, status: 'O', invoiceSeq: chain.invoiceSeq, invoiceNo: chain.invoiceNo });
        okCnt += 1;
      } catch (e) {
        // 한 수주의 예외(R/S 분기의 logStep 실패 포함, target 분기의 조회/사전통제/생성 실패 포함)가
        // 배치 전체를 막지 않는다 — 기록 시도 후(그마저 실패할 수 있으니 이것도 방어) 다음 수주로 계속.
        const reason = e?.message || String(e);
        results.push({ orderSeq, status: 'F', reason });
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
