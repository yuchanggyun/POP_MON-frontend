/**
 * frontend/lib/__smoke__/slPartsAutoDraft.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/slPartsAutoDraft.probe.mjs
 * 부품판매 자동 파이프라인 Phase 2 Task 1 — 수주→거래명세서 점프조회 실측 probe. READ-ONLY. DML 0건.
 * 산출: docs/erp-sl-parts-auto/probes/order_to_invoice_jump.md 의 근거 덤프.
 *
 * ★★ 핵심 발견 (①②의 결과) — 브리프 가정과 다르다:
 *   2002821(FrmSLInvoice_evdm)에 JumpPgmSeq로 직결되는 이벤트 10건 중 원천 PgmSeq=2000037
 *   (FrmSLOrderOption_evdm, 수주입력(부품)_evdm)은 없다(§1 인벤토리 참조 — "부재 확정").
 *   대신 2000037 자신의 이벤트 테이블에 EventSeq=22 "거래명세서"(PgmMethodSeq=49 ProgJump,
 *   JumpPgmSeq=**1275**=FrmSLInvoice 표준화면, EventType=1, Visible=1)가 실재한다.
 *   즉 수주→거래명세서 점프는 EVDM 화면(2002821)이 아니라 **표준 화면(1275)**을 목적지로 한다.
 *   점프조회 자체는 svc 2179("비즈니스-수주") m11 "점프조회" 체인이 수행하며, 목적지 화면(1267
 *   출하의뢰/1275 거래명세서/977 생산의뢰 등)에 무관하게 공용으로 쓰인다 — 목적지 분기는
 *   ord9 `_SSLOrderJumpCheck`의 `@WorkingTag` 값(OrderINV/SerlINV 등)에 있다(SP 소스 실측, §2).
 *   Task 2는 이 SP들(§3)의 출력을 WRITE_*_KEYS 계약에 매핑하면 된다 — 물리적으로 방문하는 화면
 *   번호(1275)는 EVDM 개발대상이 아니므로 웹 재현과 무관하고, 중요한 것은 SP가 채우는 데이터가
 *   2002821과 동일한 실테이블(_TSLInvoice/_TSLInvoiceItem)을 향한다는 사실이다.
 */
import { getPool, sql } from '../db.mjs';
import { escapeXml } from '../ksXml.mjs';

const pool = await getPool();
const ORDER_PGM = 2000037; // FrmSLOrderOption_evdm 수주입력(부품)_evdm
const INVOICE_PGM_EVDM = 2002821; // FrmSLInvoice_evdm

// ① 2002821으로 향하는 전체 JumpPgmSeq 인바운드 이벤트 — 원천이 2000037인지 확인
const inbound = await pool.request().query(`
  SELECT e.PgmSeq AS SrcPgmSeq, p.PgmId AS SrcPgmId, p.Caption AS SrcCaption,
         e.EventSeq, e.EventType, e.EventTitle, e.PgmMethodSeq, e.JumpPgmSeq, e.JumpMode, e.Visible
    FROM EVDMCommon.dbo._TCAPgmEvent e WITH (NOLOCK)
    JOIN EVDMCommon.dbo._TCAPgm p WITH (NOLOCK) ON p.PgmSeq = e.PgmSeq
   WHERE e.JumpPgmSeq = @invoicePgm
   ORDER BY e.PgmSeq, e.EventSeq`.replace('@invoicePgm', String(INVOICE_PGM_EVDM)));
console.log(`=== ① 2002821(JumpPgmSeq) 인바운드 이벤트 전체 (${inbound.recordset.length}건) ===`);
for (const r of inbound.recordset) {
  console.log(r.SrcPgmSeq, r.SrcPgmId, `"${r.SrcCaption}"`, '| ev', r.EventSeq, 'type', r.EventType,
    r.EventTitle, '| m', r.PgmMethodSeq, 'vis', r.Visible);
}
const from2000037 = inbound.recordset.filter((r) => r.SrcPgmSeq === ORDER_PGM);
console.log(`\n→ 원천 PgmSeq=${ORDER_PGM}(수주) 발 이벤트: ${from2000037.length}건 → ${from2000037.length === 0 ? '부재 확정(2002821 직결 없음)' : 'FOUND'}`);

// ①-b 2000037(수주) 자신의 전체 메서드/이벤트 — "거래명세서" 이벤트가 어디로 가는지 확인
const orderMethods = await pool.request().query(`
  SELECT PgmMethodSeq, PgmMethodName FROM EVDMCommon.dbo._TCAPgmMethod WITH (NOLOCK)
   WHERE PgmSeq = ${ORDER_PGM} ORDER BY PgmMethodSeq`);
console.log(`\n=== ①-b ${ORDER_PGM} 메서드 인벤토리 (${orderMethods.recordset.length}건) ===`);
for (const r of orderMethods.recordset) console.log(r.PgmMethodSeq, r.PgmMethodName);

const orderEvents = await pool.request().query(`
  SELECT EventSeq, EventType, EventTitle, PgmMethodSeq, JumpPgmSeq, JumpMode, Visible
    FROM EVDMCommon.dbo._TCAPgmEvent WITH (NOLOCK) WHERE PgmSeq = ${ORDER_PGM} ORDER BY EventSeq`);
console.log(`\n=== ①-c ${ORDER_PGM} 이벤트 전체 (${orderEvents.recordset.length}건) ===`);
for (const r of orderEvents.recordset) {
  console.log(r.EventSeq, 'type', r.EventType, r.EventTitle, '| m', r.PgmMethodSeq,
    '| jump->', r.JumpPgmSeq, 'mode', r.JumpMode, 'vis', r.Visible);
}

// 대상 PgmMethodSeq = 49 (ProgJump) — EventSeq=22 "거래명세서" jump->1275 가 참조하는 메서드
const targetEvent = orderEvents.recordset.find((r) => r.EventTitle === '거래명세서');
console.log('\n→ "거래명세서" 이벤트:', JSON.stringify(targetEvent));

// ①-d m49(ProgJump) 실행표 상세 (SelectType/TargetControlName/svc/method 포함)
const m49 = await pool.request().query(`
  SELECT ExecuteSeq, PgmMethodType, TargetControlName, SelectType, ServiceSeq, MethodSeq, PgmMethodScript
    FROM EVDMCommon.dbo._TCAPgmMethodItem WITH (NOLOCK)
   WHERE PgmSeq = ${ORDER_PGM} AND PgmMethodSeq = ${targetEvent?.PgmMethodSeq ?? 49}
   ORDER BY ExecuteSeq`);
console.log(`\n=== ①-d m${targetEvent?.PgmMethodSeq ?? 49} (ProgJump) 실행표 (${m49.recordset.length}스텝) ===`);
for (const r of m49.recordset) {
  console.log(r.ExecuteSeq, r.PgmMethodType, '| tgt', r.TargetControlName || '', '| sel', r.SelectType,
    '| svc', r.ServiceSeq, 'm', r.MethodSeq);
  if (r.PgmMethodScript) console.log('   lua:', r.PgmMethodScript.replace(/\n/g, ' \\n ').slice(0, 400));
}

// ② 점프 목적지 화면(1275/1267/977 등) 메타 확인
const dest = await pool.request().query(`
  SELECT PgmSeq, PgmId, Caption, PgmType, ServiceSeq
    FROM EVDMCommon.dbo._TCAPgm WITH (NOLOCK) WHERE PgmSeq IN (1275, 1267, 977, 1125)`);
console.log('\n=== ② 점프 목적지 화면 메타 ===');
for (const r of dest.recordset) console.log(JSON.stringify(r));

// ③ svc 2179("비즈니스-수주") m11 "점프조회" KWF 언바인딩 — per-step ProcessServiceSeq/SP
const kwf = await pool.request().query(`
  SELECT k.OrderSeq, k.CallType, k.ProcessServiceSeq, k.ProcessMethodSeq, k.ParametersType,
         k.NotUse, k.JoinType, k.UseAllDataBlock, q.SqlScriptID
    FROM EVDMCommon.dbo._TCAServiceMethodKWF k WITH (NOLOCK)
    LEFT JOIN EVDMCommon.dbo._TCAServiceMethodScript s WITH (NOLOCK)
      ON s.CompanySeq = k.CompanySeq AND s.ServiceSeq = k.ProcessServiceSeq
     AND s.MethodSeq = k.ProcessMethodSeq AND s.SqlScriptSeq > 0
    LEFT JOIN EVDMCommon.dbo._TCASQLScripts q WITH (NOLOCK) ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
   WHERE k.ServiceSeq = 2179 AND k.MethodSeq = 11 AND ISNULL(k.NotUse,0) = 0
   ORDER BY k.OrderSeq`);
console.log('\n=== ③ svc 2179 m11 "점프조회" KWF (per-step @ServiceSeq) ===');
for (const r of kwf.recordset) {
  console.log(`ord${r.OrderSeq}`, '| @ServiceSeq', r.ProcessServiceSeq, 'pm', r.ProcessMethodSeq,
    '| SP', r.SqlScriptID || '(Lua/없음)', '| Param', r.ParametersType, '| JoinType', r.JoinType);
}

// ③-b 원천 SP 3종 sp_helptext 전문 — 헤더(_SSLOrderQuery) + 체크(_SSLOrderJumpCheck) + 라인(_SSLOrderJumpItemQuery)
const SPS = ['_SSLOrderQuery', '_SSLOrderJumpCheck', '_SSLOrderJumpItemQuery'];
for (const sp of SPS) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp.replace(/[^A-Za-z0-9_]/g, '')}'`);
  console.log(`\n=== ③-b ${sp} 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}

// ④ svc 2178 DataBlock1/2 WITH 스키마 원문 (케이싱 감사 정본, .206 _TCAServiceDataBlockSQL.CrTableSQL)
const db2178 = await pool.request().query(`
  SELECT DataBlock, CrTableSQL FROM EVDMCommon.dbo._TCAServiceDataBlockSQL WITH (NOLOCK)
   WHERE ServiceSeq = 2178 ORDER BY DataBlock`);
console.log(`\n=== ④ svc 2178 DataBlock 스키마 (${db2178.recordset.length}건) ===`);
for (const r of db2178.recordset) console.log(`-- DataBlock ${r.DataBlock}\n${r.CrTableSQL}\n`);

// ⑤ _TCOMProgTable 16/18/19 — ProgTableSeq=19(_TSLOrderItem) 권위 확인
const prog = await pool.request().query(`
  SELECT ProgTableSeq, ProgTableName, ProgTableKorName, ProgTableSeqColumn, ProgTableSerlColumn,
         ProgTableSubSerlColumn, ProgTableQtyColumn, ProgTableSTDQtyColumn, ProgTableAmtColumn, ProgTableVATColumn
    FROM _TCOMProgTable WITH (NOLOCK) WHERE ProgTableSeq IN (16, 18, 19)`);
console.log('\n=== ⑤ _TCOMProgTable 16/18/19 ===');
for (const r of prog.recordset) console.log(JSON.stringify(r));

// ⑥ 대상 수주 1건 선정 — queryTargets(badge='target', 수주 단위 judgeOrderBadge)
const { queryTargets } = await import('../slPartsAuto.mjs');
const { groupOrders } = await import('../slPartsAutoCodes.mjs');
const rows = await queryTargets(pool, { months: 12 });
const orders = groupOrders(rows);
const targetOrders = orders.filter((o) => o.badge === 'target');
console.log(`\n=== ⑥ 대상 수주(badge=target) ${targetOrders.length}건 중 1건 선정 ===`);
const t = targetOrders[0];
if (!t) {
  console.log('⚠ 대상 수주가 현재 0건 — EXEC 테스트 스킵');
  process.exit(0);
}
console.log('선정:', t.orderSeq, t.orderNo, t.custName, '| lines', t.lines.length);

// ⑦ EXEC 테스트(READ-ONLY, 조회 전용 확인됨) — 헤더 _SSLOrderQuery + 라인 _SSLOrderJumpItemQuery
//    xmlFlags=2(element-centric), WorkingTag='OrderINV'(수주헤더 점프 — _SSLOrderJumpCheck 분기와 동일 태그 사용)
function buildEnvelope1Row(blockName, fields) {
  const inner = Object.entries(fields).map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`).join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

async function execReadOnly(spName, blockName, fields, serviceSeq) {
  const xml = buildEnvelope1Row(blockName, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'OrderINV');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, ORDER_PGM);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}

console.log(`\n=== ⑦ EXEC _SSLOrderQuery (헤더, @ServiceSeq=2178, OrderSeq=${t.orderSeq}) ===`);
const headerRows = await execReadOnly('_SSLOrderQuery', 'DataBlock1', { OrderSeq: t.orderSeq }, 2178);
console.log(`행수: ${headerRows.length}`);
if (headerRows[0]) console.log(JSON.stringify(headerRows[0], null, 1));

console.log(`\n=== ⑦ EXEC _SSLOrderJumpItemQuery (라인, @ServiceSeq=2178, OrderSeq=${t.orderSeq}) ===`);
const itemRows = await execReadOnly('_SSLOrderJumpItemQuery', 'DataBlock2', { OrderSeq: t.orderSeq }, 2178);
console.log(`행수: ${itemRows.length}`);
for (const r of itemRows) console.log(JSON.stringify(r));

process.exit(0);
