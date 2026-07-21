/**
 * frontend/lib/__smoke__/slBill3569.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/slBill3569.probe.mjs
 * 3569(FrmSLBill2 세금계산서입력(매출)) 저장체인 READ-ONLY probe. DML 0건.
 * 산출: docs/erp-sl-parts-auto/probes/screen_3569_bill.md 의 근거 덤프.
 * 체인 패턴 근거: frontend/lib/erp/screenSql.mjs (검증된 KWF 체인만 사용)
 *
 * ③ 저장 SP 소스 덤프는 ②에서 나온 저장 계열 SP명을 커맨드라인 인자로 넘겨 재실행:
 *   node lib/__smoke__/slBill3569.probe.mjs _SSLBillSave _SSLBillItemSave ...
 */
import { getPool } from '../db.mjs';

const pool = await getPool();
const PGM = 3569;

// ① 메서드 인벤토리 — 이름·타입 분포 (컬럼명은 Step 1 실측: _TCAPgmMethod.PgmMethodName 확인됨)
const inv = await pool.request().input('pgm', PGM).query(`
  SELECT m.PgmMethodSeq, m.PgmMethodName,
         mi.ExecuteSeq, mi.PgmMethodType, mi.TargetControlName, mi.ServiceSeq, mi.MethodSeq
    FROM EVDMCommon.dbo._TCAPgmMethod m WITH (NOLOCK)
    LEFT JOIN EVDMCommon.dbo._TCAPgmMethodItem mi WITH (NOLOCK)
      ON mi.PgmSeq = m.PgmSeq AND mi.PgmMethodSeq = m.PgmMethodSeq
   WHERE m.PgmSeq = @pgm
   ORDER BY m.PgmMethodSeq, mi.ExecuteSeq`);
console.log('=== ① 메서드 인벤토리 ===');
for (const r of inv.recordset) {
  console.log(r.PgmMethodSeq, r.PgmMethodName, '| type', r.PgmMethodType,
    '| svc', r.ServiceSeq, 'm', r.MethodSeq, '| tgt', r.TargetControlName || '');
}

// ② 저장 계열(138005 서비스호출) per-step SP + per-step @ServiceSeq
//    ★ ProcessServiceSeq가 스텝별 @ServiceSeq — flat 바인딩 금지([[ref_kwf_per_step_serviceseq]])
const chain = await pool.request().input('pgm', PGM).query(`
  SELECT mi.PgmMethodSeq, mi.ExecuteSeq, k.OrderSeq,
         k.ProcessServiceSeq, k.ProcessMethodSeq, s.SortSeq, q.SqlScriptID
    FROM EVDMCommon.dbo._TCAPgmMethodItem mi WITH (NOLOCK)
    JOIN EVDMCommon.dbo._TCAServiceMethodKWF k WITH (NOLOCK)
      ON k.CompanySeq = mi.CompanySeq AND k.ServiceSeq = mi.ServiceSeq
     AND k.MethodSeq = mi.MethodSeq AND ISNULL(k.NotUse, 0) = 0
    JOIN EVDMCommon.dbo._TCAServiceMethodScript s WITH (NOLOCK)
      ON s.CompanySeq = k.CompanySeq AND s.ServiceSeq = k.ProcessServiceSeq
     AND s.MethodSeq = k.ProcessMethodSeq AND s.SqlScriptSeq > 0
    JOIN EVDMCommon.dbo._TCASQLScripts q WITH (NOLOCK)
      ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
   WHERE mi.PgmSeq = @pgm AND mi.PgmMethodType = 138005
   ORDER BY mi.PgmMethodSeq, mi.ExecuteSeq, k.OrderSeq, s.SortSeq`);
console.log('\n=== ② 138005 체인 (per-step ServiceSeq) ===');
for (const r of chain.recordset) {
  console.log(`m${r.PgmMethodSeq} ex${r.ExecuteSeq} ord${r.OrderSeq}`,
    '| @ServiceSeq', r.ProcessServiceSeq, 'pm', r.ProcessMethodSeq, '| SP', r.SqlScriptID);
}

// ③ 저장 SP 소스 덤프 — ②에서 나온 저장 계열 SP 전부 (커맨드라인 인자로 SP명 전달 후 재실행)
const SAVE_SPS = process.argv.slice(2); // 사용: node ... _SSLBillSave _SSLBillItemSave ...
for (const sp of SAVE_SPS) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp.replace(/[^A-Za-z0-9_]/g, '')}'`);
  console.log(`\n=== ③ ${sp} 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}

// ④ 쓰기 테이블 NOT NULL(+default 없음) 열거 — 서브2~4 계약 감사의 원자료
for (const t of ['_TSLBill', '_TSLBillItem', '_TSLSalesBillRelation']) {
  const r = await pool.request().query(`
    SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.max_length, c.is_nullable,
           CASE WHEN dc.object_id IS NULL THEN 0 ELSE 1 END AS has_default
      FROM sys.columns c
      LEFT JOIN sys.default_constraints dc
        ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
     WHERE c.object_id = OBJECT_ID('${t}') ORDER BY c.column_id`);
  console.log(`\n=== ④ ${t} (${r.recordset.length}열) — NOT NULL & no-default만 표시 ===`);
  for (const c of r.recordset) {
    if (!c.is_nullable && !c.has_default) console.log(c.name, c.type, c.max_length);
  }
}

// ⑤ 이력 DDL 길이 실측 — InvoiceNo/BillNo 실길이 (Task 6 DDL에 반영)
const len = await pool.request().query(`
  SELECT '_TSLInvoice.InvoiceNo' AS col, max_length FROM sys.columns
   WHERE object_id = OBJECT_ID('_TSLInvoice') AND name = 'InvoiceNo'
  UNION ALL
  SELECT '_TSLBill.BillNo', max_length FROM sys.columns
   WHERE object_id = OBJECT_ID('_TSLBill') AND name = 'BillNo'`);
console.log('\n=== ⑤ 문서번호 실길이 (nvarchar는 max_length/2) ===');
for (const r of len.recordset) console.log(r.col, r.max_length);

// ⑥ DataBlock CrTableSQL 원문 — 케이싱 감사 정본 (.226↔.206 드리프트 실사고: STDUnitQty/StdUnitQty)
//    대상: svc 2327/2328(거래명세서 m2/m7 봉투) + 3569 저장 svc(②의 ProcessServiceSeq 전부, Task 1 §2 표 기준 수동 갱신)
//    실컬럼 실측(EVDMCommon.sys.columns, 2026-07-21): DataFieldSeq 컬럼 없음 → DataBlock(nvarchar)이 행 식별자.
//    CompanySeq 실측: 이 테이블은 전량 CompanySeq=0(메타 템플릿) — 팬아웃 없어 필터 불필요.
const AUDIT_SVCS = [2327, 2328, 4960, 2639, 4784, 2629, 2637, 3048, 3181, 3151, 2619];
for (const svc of AUDIT_SVCS) {
  const r = await pool.request().input('svc', svc).query(`
    SELECT DataBlock, CrTableSQL
      FROM EVDMCommon.dbo._TCAServiceDataBlockSQL WITH (NOLOCK)
     WHERE ServiceSeq = @svc ORDER BY DataBlock`);
  console.log(`\n=== ⑥ svc ${svc} DataBlock CrTableSQL (${r.recordset.length}건) ===`);
  for (const x of r.recordset) console.log(`-- DataBlock ${x.DataBlock}\n${x.CrTableSQL}`);
}

process.exit(0);
