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
import { buildDraftHeader, mapOrderLineToInvoiceItem } from './slPartsAutoRunCodes.mjs';

// probe §2.1/§2.3 EXEC 실측 봉투(§3) 그대로: 표준 8-파라미터 시그니처, xmlFlags=2(element-centric).
const JUMP_SERVICE_SEQ = 2178; // svc 2178 — _SSLOrderQuery(m6)/_SSLOrderJumpItemQuery(m12) 공용
const ORDER_PGM_SEQ = 2000037; // FrmSLOrderOption_evdm — probe §3 EXEC 테스트가 사용한 @PgmSeq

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

    items.push(mapOrderLineToInvoiceItem(jumpRow, remainQty));
    sourceLinks.push({
      fromTableSeq: 19, // _TCOMProgTable ProgTableSeq=19(_TSLOrderItem) — probe §5 권위
      fromSeq: jumpRow.OrderSeq,
      fromSerl: jumpRow.OrderSerl,
      qty: remainQty,
    });
  }

  const header = buildDraftHeader(jumpHeaderRow);
  return { header, items, sourceLinks };
}
