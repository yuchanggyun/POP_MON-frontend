/**
 * frontend/lib/__smoke__/oppAccSeq.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/oppAccSeq.probe.mjs
 * READ-ONLY 재조사: _TSLBill.OppAccSeq(상대계정) 결정 로직.
 * SELECT/EXEC(조회SP)/sp_helptext만 — DML 0건.
 *
 * 선행 판정(뒤집힘): docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md §6.2 #15는
 * "동일 CustSeq/DeptSeq 내에서도 12개 값 분산 → 상수화 불가 → caller-required"(③확인불가)로 결론.
 * 이 probe는 CustSeq/DeptSeq가 아니라 **BizUnit + UMBillKind**를 통제변수로 다시 봤고,
 * 그 결과 완전 결정론(①)임이 드러났다 — 아래 판정 근거 참조.
 *
 * 판정: ① 결정 SP/규칙 존재(재현 가능)
 *   OppAccSeq =
 *     1581 ("미수금(유상사급)")                          if UMBillKind == 8027011(유상사급)
 *     BizUnit별 "외상매출금(<BizUnit>-내수)" 계정 AccSeq   otherwise
 *   후자의 BizUnit→AccSeq 매핑은 하드코딩이 아니라 3569 화면 자신의 코드도움 체인
 *   (_TCAPgmControls.CodeHelpConst=40032 → _TCACodeHelpData → SP `_SCACodeHelpSlipAutoEnvRowAccSeq`)
 *   을 그대로 EXEC 재현해서 얻는다 — 화면이 실제로 쓰는 후보 리스트 그 자체.
 */
import { getPool, sql } from '../db.mjs';

const pool = await getPool();

// ============================================================
// 1. 3569 컨트롤 txtOppAccName의 코드도움 체인 식별
// ============================================================
console.log('=== 1. _TCAPgmControls(3569) txtOppAccName/txtVatAccName 전체 컬럼 ===');
const ctrl = await pool.request().query(`
  SELECT ControlName, DataFieldName, DataFieldCd, CodeHelpConst, CodeHelpParams, DefaultValue, IsCombo
    FROM EVDMCommon.dbo._TCAPgmControls WITH (NOLOCK)
   WHERE PgmSeq = 3569 AND ControlName IN ('txtOppAccName','txtVatAccName')`);
console.log(ctrl.recordset);

console.log('\n=== 1-b. _TCACodeHelpData(CodeHelpConst=40032) 정의 — 코드도움 SP/테이블 ===');
const chd = await pool.request().query(`
  SELECT CodeHelpSeq, CodeHelpTitle, CodeHelpSpName, TableName, SeqColumnName, NameColumnName
    FROM EVDMCommon.dbo._TCACodeHelpData WITH (NOLOCK) WHERE CodeHelpSeq = 40032`);
console.log(chd.recordset);

// ============================================================
// 2. _TACSlipKind — PgmSeq 3569 → SlipKindNo 매핑
// ============================================================
console.log('\n=== 2. _TACSlipKind WHERE PgmSeq=3569 ===');
const slipKind = await pool.request().query(`
  SELECT SlipKind, SlipKindName, SlipKindNo, PgmSeq, TableName
    FROM _TACSlipKind WITH (NOLOCK) WHERE CompanySeq=1 AND PgmSeq=3569`);
console.log(slipKind.recordset);

// ============================================================
// 3. 실제 EXEC 재현 — 화면이 쓰는 코드도움 후보 리스트 그대로 (READ-ONLY 조회 SP)
//    @Param1=3569(PgmSeq), @Param2='1'(IsAnti=상대계정), @Param3=''(VAT계정 제외), @Param4=''
// ============================================================
console.log('\n=== 3. EXEC _SCACodeHelpSlipAutoEnvRowAccSeq(Param1=3569,Param2=1,Param3=,Param4=) ===');
console.log('(COMBO_FIRST가 실제로 뽑는 후보 리스트 — ORDER BY IsDftAcc DESC, RowSort ASC)');
const req = pool.request();
req.input('WorkingTag', sql.NVarChar(1), '');
req.input('LanguageSeq', sql.Int, 1);
req.input('CodeHelpSeq', sql.Int, 40032);
req.input('DefQueryOption', sql.Int, 1);
req.input('CodeHelpType', sql.TinyInt, 1);
req.input('PageCount', sql.Int, 1000);
req.input('CompanySeq', sql.Int, 1);
req.input('Keyword', sql.NVarChar(50), '');
req.input('Param1', sql.NVarChar(50), '3569');
req.input('Param2', sql.NVarChar(50), '1');
req.input('Param3', sql.NVarChar(50), '');
req.input('Param4', sql.NVarChar(100), '');
const candResult = await req.execute('_SCACodeHelpSlipAutoEnvRowAccSeq');
console.log(`후보 ${candResult.recordset.length}건 (전부 IsDftAcc='0' — RowSort ASC로만 정렬, 최소 RowSort=AccSeq 21 "외상매출금(ATT-내수)"이 순수 COMBO_FIRST 결과)`);
console.log(candResult.recordset);

// ============================================================
// 4. 실데이터 대조 — BizUnit으로 통제하면 완전 결정론인지 검증
// ============================================================
console.log('\n=== 4-a. BizUnit별 _TSLBill.OppAccSeq distinct 개수(내수, 최근3개월) — 1이면 완전결정, 2면 유상사급 예외 1건 ===');
const distinctPerBiz = await pool.request().query(`
  SELECT B.BizUnit, bu.BizUnitName, COUNT(DISTINCT B.OppAccSeq) AS distinctOppAcc, COUNT(*) AS totalRows
    FROM _TSLBill B WITH (NOLOCK)
    LEFT JOIN _TDABizUnit bu WITH (NOLOCK) ON bu.CompanySeq=B.CompanySeq AND bu.BizUnit=B.BizUnit
   WHERE B.SMExpKind = 8009001 AND B.LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY B.BizUnit, bu.BizUnitName ORDER BY B.BizUnit`);
console.log(distinctPerBiz.recordset);

console.log('\n=== 4-b. UMBillKind x OppAccSeq 상관관계 — 8027011(유상사급) <=> 1581(미수금) 1:1 검증 ===');
const corr = await pool.request().query(`
  SELECT UMBillKind, OppAccSeq, COUNT(*) AS cnt
    FROM _TSLBill WITH (NOLOCK)
   WHERE SMExpKind = 8009001 AND LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY UMBillKind, OppAccSeq ORDER BY UMBillKind, cnt DESC`);
console.log(corr.recordset);

console.log('\n=== 4-c. 782(부품) population 실제 BizUnit x UMBillKind 믹스 (최근6개월, _TSLSalesItem.WHSeq=782 경유) ===');
const parts782 = await pool.request().query(`
  SELECT B.BizUnit, B.UMBillKind, COUNT(*) AS cnt
    FROM _TSLBill B WITH (NOLOCK)
    JOIN _TSLSalesBillRelation R WITH (NOLOCK) ON R.CompanySeq=B.CompanySeq AND R.BillSeq=B.BillSeq
    JOIN _TSLSalesItem SI WITH (NOLOCK) ON SI.CompanySeq=B.CompanySeq AND SI.SalesSeq=R.SalesSeq
   WHERE SI.WHSeq = 782 AND B.LastDateTime >= DATEADD(MONTH, -6, GETDATE())
   GROUP BY B.BizUnit, B.UMBillKind`);
console.log(parts782.recordset);

// ============================================================
// 5. 대조군 — Bill.OppAccSeq와 연결된 Sales.OppAccSeq 일치율 (동일 값이 양쪽에 실림을 확인)
// ============================================================
console.log('\n=== 5. Bill.OppAccSeq == 연결된 Sales.OppAccSeq 일치율 (_TSLSalesBillRelation 경유, 최근 200건) ===');
const pairCheck = await pool.request().query(`
  SELECT TOP 200 Bill.OppAccSeq AS BillOppAcc, Sales.OppAccSeq AS SalesOppAcc,
         CASE WHEN Bill.OppAccSeq = Sales.OppAccSeq THEN 1 ELSE 0 END AS Matches
    FROM _TSLSalesBillRelation R WITH (NOLOCK)
    JOIN _TSLBill Bill WITH (NOLOCK) ON Bill.CompanySeq = R.CompanySeq AND Bill.BillSeq = R.BillSeq
    JOIN _TSLSales Sales WITH (NOLOCK) ON Sales.CompanySeq = R.CompanySeq AND Sales.SalesSeq = R.SalesSeq
   WHERE Bill.SMExpKind = 8009001
   ORDER BY Bill.LastDateTime DESC`);
const total = pairCheck.recordset.length;
const matched = pairCheck.recordset.filter((r) => r.Matches === 1).length;
console.log(`총 ${total}건 중 일치 = ${matched}건 (${total ? ((matched / total) * 100).toFixed(1) : 0}%)`);

// ============================================================
// 6. 마스터 컬럼 전수 검색 참고용 (②가설 배제 확인 — _TDACust 등에 OppAcc 기본값 컬럼 없음)
// ============================================================
console.log('\n=== 6. _TDACust(거래처마스터) Acc 계열 컬럼 (0건이면 거래처 마스터发 기본값 아님) ===');
const custAccCols = await pool.request().query(`
  SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('_TDACust') AND name LIKE '%Acc%'`);
console.log(custAccCols.recordset);

console.log('\n=== DONE ===');
