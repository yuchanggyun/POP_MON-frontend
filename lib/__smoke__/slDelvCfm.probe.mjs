/**
 * frontend/lib/__smoke__/slDelvCfm.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/slDelvCfm.probe.mjs
 * 부품판매 반자동화 Phase 3 Task 1 — 출고확정(svc 2327 m7 GenDelvCfm) 체인 전수 +
 * 부분출고 금액 공식(_SSLOrderJumpItemQuery) READ-ONLY probe. DML 0건.
 * 산출: docs/erp-sl-parts-auto/probes/invoice_delvcfm_m7.md · partial_amount_formula.md 의 근거 덤프.
 * 체인 패턴 근거: frontend/lib/erp/screenSql.mjs (검증된 KWF 체인만 사용)
 * 선례: slBill3569.probe.mjs(P0) · slPartsAutoDraft.probe.mjs(P2 Task1)
 * §⑧~⑪(2026-07-24 Task 3 리뷰 반영): Task 3 구현(ksXmlWrite.mjs DELVCFM_*)이 근거로 쓴 4개 조회를
 * 재현성 확보를 위해 이 체크인된 스크립트에 편입 — invoice_delvcfm_m7.md §1.3/§2.2 각주가 가리킨다.
 */
import { getPool } from '../db.mjs';

const pool = await getPool();
const PGM = 2002821; // FrmSLInvoice_evdm 거래명세서입력_evdm

// ① 2002821 m23(GenDelvCfm)/m24(DelvCfm) 실행표 — Lua 포함 (WorkingTag A/D 분기 위치 확인)
for (const pm of [23, 24]) {
  const r = await pool.request().query(`
    SELECT ExecuteSeq, PgmMethodType, TargetControlName, SelectType, ServiceSeq, MethodSeq, PgmMethodScript
      FROM EVDMCommon.dbo._TCAPgmMethodItem WITH (NOLOCK)
     WHERE PgmSeq = ${PGM} AND PgmMethodSeq = ${pm}
     ORDER BY ExecuteSeq`);
  console.log(`\n=== ① m${pm} 실행표 (${r.recordset.length}스텝) ===`);
  for (const x of r.recordset) {
    console.log(x.ExecuteSeq, x.PgmMethodType, '| tgt', x.TargetControlName || '', '| sel', x.SelectType,
      '| svc', x.ServiceSeq, 'm', x.MethodSeq);
    if (x.PgmMethodScript) console.log('   lua:', x.PgmMethodScript);
  }
}

// ② svc 2327 m7 KWF 체인 전수 (per-step @ServiceSeq — [[ref_kwf_per_step_serviceseq]])
const kwf = await pool.request().query(`
  SELECT k.OrderSeq, k.CallType, k.ProcessServiceSeq, k.ProcessMethodSeq, k.ParametersType,
         k.NotUse, k.JoinType, q.SqlScriptID
    FROM EVDMCommon.dbo._TCAServiceMethodKWF k WITH (NOLOCK)
    LEFT JOIN EVDMCommon.dbo._TCAServiceMethodScript s WITH (NOLOCK)
      ON s.CompanySeq = k.CompanySeq AND s.ServiceSeq = k.ProcessServiceSeq
     AND s.MethodSeq = k.ProcessMethodSeq AND s.SqlScriptSeq > 0
    LEFT JOIN EVDMCommon.dbo._TCASQLScripts q WITH (NOLOCK) ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
   WHERE k.ServiceSeq = 2327 AND k.MethodSeq = 7
   ORDER BY k.OrderSeq`);
console.log(`\n=== ② svc 2327 m7 KWF 전체 (NotUse 포함, ${kwf.recordset.length}행) ===`);
for (const r of kwf.recordset) {
  console.log(`ord${r.OrderSeq}`, '| notuse', r.NotUse, '| @ServiceSeq', r.ProcessServiceSeq, 'pm', r.ProcessMethodSeq,
    '| SP', r.SqlScriptID || '(Lua/없음)', '| Param', r.ParametersType, '| JoinType', r.JoinType, '| calltype', r.CallType);
}

// ③ 체인 SP 전 소스 덤프 (sp_helptext) — 8종 (WorkingTag='D' 분기·실테이블 DML 전수 확인용)
const CHAIN_SPS = [
  '_SCOMCloseItemCheck', '_SSLInvoiceDelvCfmCheck', '_SCOMConfirmCheck', '_SSLInvoiceDelvCfmSave',
  '_SSLDeleteInvoiceOutSum', '_SLGInOutDailyBatch', '_SSLCreateInvoiceOutSum',
];
// ③-b 중첩 SP (KWF에 직접 안 잡히지만 위 SP들이 EXEC로 호출하는 실제 쓰기 SP — D 대칭성 판정에 필수)
const NESTED_SPS = [
  '_SLGInOutDailyDELETE', '_SLGInOutDailyINSERT', '_SLGInOutMinusCheck', '_SSLInvoiceOutSum', '_SCOMLog',
];
for (const sp of [...CHAIN_SPS, ...NESTED_SPS]) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp.replace(/[^A-Za-z0-9_]/g, '')}'`);
  console.log(`\n=== ③ ${sp} 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}

// ④ DataBlock CrTableSQL 원문 — 필드 계약·케이싱 감사 (svc 2327/2328 + per-step 8종)
const AUDIT_SVCS = [2327, 2328, 2639, 2609, 4784, 2619];
for (const svc of AUDIT_SVCS) {
  const r = await pool.request().input('svc', svc).query(`
    SELECT DataBlock, CrTableSQL
      FROM EVDMCommon.dbo._TCAServiceDataBlockSQL WITH (NOLOCK)
     WHERE ServiceSeq = @svc ORDER BY DataBlock`);
  console.log(`\n=== ④ svc ${svc} DataBlock CrTableSQL (${r.recordset.length}건) ===`);
  for (const x of r.recordset) console.log(`-- DataBlock ${x.DataBlock}\n${x.CrTableSQL}`);
}

// ⑤ 라이브 분기 재확인 — SMSalesCrtKind/IsDelvCfm 분포, _TSLInvoiceLog LogType 분포(D 원복 잔재 실증)
const dist = await pool.request().query(`SELECT SMSalesCrtKind, COUNT(*) AS cnt FROM _TSLInvoice WITH (NOLOCK) GROUP BY SMSalesCrtKind`);
console.log('\n=== ⑤ SMSalesCrtKind 분포 (m7 GenDelvCfm 라이브성 재확인) ===');
for (const r of dist.recordset) console.log(r.SMSalesCrtKind, r.cnt);

const dist2 = await pool.request().query(`SELECT IsDelvCfm, COUNT(*) AS cnt FROM _TSLInvoice WITH (NOLOCK) GROUP BY IsDelvCfm`);
console.log('\n=== ⑤ IsDelvCfm 분포 ===');
for (const r of dist2.recordset) console.log(r.IsDelvCfm, r.cnt);

const logDist = await pool.request().query(`SELECT LogType, COUNT(*) AS cnt FROM _TSLInvoiceLog WITH (NOLOCK) GROUP BY LogType`);
console.log('\n=== ⑤ _TSLInvoiceLog.LogType 분포 (★ A 부재 확인 — D 원복 비대칭 실증) ===');
for (const r of logDist.recordset) console.log(r.LogType, r.cnt);

// ⑥ _SSLOrderJumpItemQuery 소스 (금액 공식 원문 — CurAmt/CurVAT/DomAmt/DomVAT 산출 구간)
{
  const src = await pool.request().query(`EXEC sp_helptext '_SSLOrderJumpItemQuery'`);
  console.log(`\n=== ⑥ _SSLOrderJumpItemQuery 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}

// ⑦ 검산 표본 — 운영 부분출고(Qty 불일치) 실라인, 진행연결(From=19→To=18) 경유
const sample = await pool.request().query(`
  SELECT DISTINCT
      S.FromSeq AS OrderSeq, S.FromSerl AS OrderSerl,
      S.ToSeq AS InvoiceSeq, S.ToSerl AS InvoiceSerl,
      OI.Qty AS OrderQty, OI.CurAmt AS OrderCurAmt, OI.CurVAT AS OrderCurVAT,
      OI.DomAmt AS OrderDomAmt, OI.DomVAT AS OrderDomVAT, OI.Price AS OrderPrice, OI.VATRate AS OrderVATRate,
      II.Qty AS InvQty, II.CurAmt AS InvCurAmt, II.CurVAT AS InvCurVAT,
      II.DomAmt AS InvDomAmt, II.DomVAT AS InvDomVAT, II.Price AS InvPrice, II.VATRate AS InvVATRate,
      O.ExRate AS OrderExRate, O.CurrSeq AS OrderCurrSeq
    FROM _TComSourceDaily S WITH (NOLOCK)
    JOIN _TSLOrderItem OI WITH (NOLOCK) ON OI.CompanySeq = S.CompanySeq AND OI.OrderSeq = S.FromSeq AND OI.OrderSerl = S.FromSerl
    JOIN _TSLOrder O WITH (NOLOCK) ON O.CompanySeq = OI.CompanySeq AND O.OrderSeq = OI.OrderSeq
    JOIN _TSLInvoiceItem II WITH (NOLOCK) ON II.CompanySeq = S.CompanySeq AND II.InvoiceSeq = S.ToSeq AND II.InvoiceSerl = S.ToSerl
   WHERE S.FromTableSeq = 19 AND S.ToTableSeq = 18
     AND OI.Qty <> II.Qty
   ORDER BY S.ToSeq DESC`);
console.log(`\n=== ⑦ 부분출고(Qty 불일치) 검산 표본 (${sample.recordset.length}건 distinct) ===`);
for (const r of sample.recordset) console.log(JSON.stringify(r));

// ⑧ KWF `Script` 컬럼 — svc 2327 m7 ord1 Lua 원문. ord2 `_SCOMCloseItemCheck`에 넘기는 bare
//    `CheckServiceSeq`/`CheckMethodSeq`가 `base.serviceSeq`/`base.methodSeq`(=자기 자신, 2327/7)임을
//    실물 Lua로 재현 — ksXmlWrite.mjs DELVCFM_KWF_SERVICE_SEQ/DELVCFM_KWF_METHOD_SEQ 근거.
const ord1Script = await pool.request().query(`
  SELECT OrderSeq, CallType, Script
    FROM EVDMCommon.dbo._TCAServiceMethodKWF WITH (NOLOCK)
   WHERE ServiceSeq = 2327 AND MethodSeq = 7 AND OrderSeq = 1`);
console.log(`\n=== ⑧ svc 2327 m7 ord1 Lua 원문 (Script 컬럼, ${ord1Script.recordset.length}행) ===`);
for (const r of ord1Script.recordset) console.log(r.Script);

// ⑨ `_TCOMClosingDefineService`(ServiceSeq=2327/MethodSeq=7 self 등록행 실존) + `_TCOMClosingDefine`
//    (IsUseClosing — 마감판정이 실제로 켜져 있는지) — ord2 `_SCOMCloseItemCheck`가 조인하는 등록 정본.
const closingSvc = await pool.request().query(`
  SELECT S.CompanySeq, S.ClosingSeq, S.ServiceSeq, S.MethodSeq
    FROM _TCOMClosingDefineService S WITH (NOLOCK)
   WHERE S.ServiceSeq = 2327 AND S.MethodSeq = 7
   ORDER BY S.CompanySeq, S.ClosingSeq`);
console.log(`\n=== ⑨-a _TCOMClosingDefineService ServiceSeq=2327 MethodSeq=7 등록행 (${closingSvc.recordset.length}행) ===`);
for (const r of closingSvc.recordset) console.log(JSON.stringify(r));

const closingDef = await pool.request().query(`
  SELECT DISTINCT D.ClosingSeq, D.ClosingName, D.IsUseClosing, D.Level1DataBlock, D.Level2DataBlock
    FROM _TCOMClosingDefineService S WITH (NOLOCK)
    JOIN _TCOMClosingDefine D WITH (NOLOCK) ON D.CompanySeq = S.CompanySeq AND D.ClosingSeq = S.ClosingSeq
   WHERE S.ServiceSeq = 2327 AND S.MethodSeq = 7`);
console.log(`\n=== ⑨-b _TCOMClosingDefine (join, IsUseClosing/Level1DataBlock, ${closingDef.recordset.length}행) ===`);
for (const r of closingDef.recordset) console.log(JSON.stringify(r));

// ⑩ sp_helptext '_SLGInOutDailyForInvoice' — ord9 `_SLGInOutDailyBatch`가 InOutType 10-19에서 호출하는
//    중첩 SP. `A.InOutSeq = B.InvoiceSeq`(_TSLInvoice) 조인으로 InOutSeq=InvoiceSeq를 소스 레벨에서 확증.
{
  const src = await pool.request().query(`EXEC sp_helptext '_SLGInOutDailyForInvoice'`);
  console.log(`\n=== ⑩ _SLGInOutDailyForInvoice 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}

// ⑪ `_TLGInOutDaily.InOutType` 분포(`_TSLInvoice` 조인 기준) — ord9 DELVCFM_INOUT_TYPE=10(지배값) 채택 근거.
const inOutTypeDist = await pool.request().query(`
  SELECT D.InOutType, COUNT(*) AS cnt
    FROM _TLGInOutDaily D WITH (NOLOCK)
    JOIN _TSLInvoice I WITH (NOLOCK) ON I.CompanySeq = D.CompanySeq AND I.InvoiceSeq = D.InOutSeq
   WHERE D.InOutType BETWEEN 10 AND 19
   GROUP BY D.InOutType
   ORDER BY D.InOutType`);
console.log(`\n=== ⑪ _TLGInOutDaily.InOutType 분포 (_TSLInvoice 조인, ${inOutTypeDist.recordset.length}종) ===`);
for (const r of inOutTypeDist.recordset) console.log(r.InOutType, r.cnt);

process.exit(0);
