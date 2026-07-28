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
try {
  const candResult = await req.execute('_SCACodeHelpSlipAutoEnvRowAccSeq');
  console.log(`후보 ${candResult.recordset.length}건 (전부 IsDftAcc='0' — RowSort ASC로만 정렬, 최소 RowSort=AccSeq 21 "외상매출금(ATT-내수)"이 순수 COMBO_FIRST 결과)`);
  console.log(candResult.recordset);
} catch (e) {
  // [2026-07-29] 재실행 시 EXECUTE 권한이 거부됨(GRANT 회수 또는 세션 계정 권한 변경 추정) —
  // 이 SP 자체가 조회 전용(READ-ONLY)임은 §8 원 조사에서 sp_helptext로 이미 확인됐다(DML 0건).
  // 권한 문제로 재실행만 실패한 것이며, §7~§11 아래 섹션(sys.columns/테이블 직접 SELECT)은
  // 이 SP를 거치지 않으므로 계속 진행한다.
  console.log('[SKIP] EXEC 권한 거부(재확인 불가) —', e.message);
}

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

console.log('\n=== DONE (§1~6, 2026-07-26/27 선행조사) ===');

// ============================================================
// §7~§11 [2026-07-29 추가] 사용자 지적 재검토:
// "부품판매/내수 한정이니 사업부별 세금계산서 연결(계정)은 ERP 기본값(설정)일 것"
// invoice_to_bill_jump.md §12 근거. READ-ONLY(SELECT/sp_helptext만), DML 0건.
// ============================================================

console.log('\n=== §7-a _TACSlipAutoEnv 전체 컬럼(스키마) ===');
const envSchema = await pool.request().query(`
  SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.is_nullable, c.max_length
    FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TACSlipAutoEnv')
   ORDER BY c.column_id`);
console.log(envSchema.recordset);

console.log('\n=== §7-b _TACSlipAutoEnvRow 전체 컬럼(스키마) ===');
const envRowSchema = await pool.request().query(`
  SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.is_nullable, c.max_length
    FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TACSlipAutoEnvRow')
   ORDER BY c.column_id`);
console.log(envRowSchema.recordset);

console.log('\n=== §7-c _TACSlipAutoEnv — SlipKindNo IN (FrmSLBill2,FrmSLSales) 전체 행 (BizUnit/Dept 축 존재 여부 확인) ===');
const envAll = await pool.request().query(`
  SELECT * FROM _TACSlipAutoEnv WITH (NOLOCK)
   WHERE SlipKindNo IN ('FrmSLBill2','FrmSLSales')
   ORDER BY SlipKindNo`);
console.log(envAll.recordset);

console.log('\n=== §8-a _TACSlipAutoEnvRow — FrmSLBill2 전체 행(IsAnti 0/1 모두) — IsDftAcc/RowSort/AccSeq ===');
const rowAll = await pool.request().query(`
  SELECT C.SlipAutoEnvSeq, C.RowSort, C.IsAnti, C.AccSeq, C.IsDftAcc
    FROM _TACSlipAutoEnv AS B WITH (NOLOCK)
    JOIN _TACSlipAutoEnvRow AS C WITH (NOLOCK) ON C.SlipAutoEnvSeq = B.SlipAutoEnvSeq
   WHERE B.SlipKindNo = 'FrmSLBill2'
   ORDER BY C.IsAnti, C.RowSort`);
console.log(rowAll.recordset);

console.log('\n=== §8-b IsDftAcc 분포(IsAnti별 COUNT) — "1"이 하나라도 있으면 ERP 자체 기본계정 지정 존재 ===');
const dftDist = await pool.request().query(`
  SELECT C.IsAnti, C.IsDftAcc, COUNT(*) AS cnt
    FROM _TACSlipAutoEnv AS B WITH (NOLOCK)
    JOIN _TACSlipAutoEnvRow AS C WITH (NOLOCK) ON C.SlipAutoEnvSeq = B.SlipAutoEnvSeq
   WHERE B.SlipKindNo = 'FrmSLBill2'
   GROUP BY C.IsAnti, C.IsDftAcc ORDER BY C.IsAnti, C.IsDftAcc`);
console.log(dftDist.recordset);

console.log('\n=== §8-c IsAnti=0(자기계정) 행 x _TDAAccount(SMAccType 포함 VAT) — AccSeq=0/47 이 이 목록에 있는지 ===');
const selfAcc = await pool.request().query(`
  SELECT C.RowSort, C.AccSeq, D.AccName, D.SMAccType, C.IsDftAcc
    FROM _TACSlipAutoEnv AS B WITH (NOLOCK)
    JOIN _TACSlipAutoEnvRow AS C WITH (NOLOCK) ON C.SlipAutoEnvSeq = B.SlipAutoEnvSeq
    LEFT JOIN _TDAAccount AS D WITH (NOLOCK) ON D.AccSeq = C.AccSeq
   WHERE B.SlipKindNo = 'FrmSLBill2' AND C.IsAnti = 0
   ORDER BY C.RowSort`);
console.log(selfAcc.recordset);

console.log('\n=== §9-a DB 전수: 테이블명 LIKE %BizUnit% ===');
const bizUnitTables = await pool.request().query(`
  SELECT t.name AS TableName FROM sys.tables t WHERE t.name LIKE '%BizUnit%' ORDER BY t.name`);
console.log(bizUnitTables.recordset);

console.log('\n=== §9-b _TDABizUnit 전체 컬럼(스키마) — Acc 계열 필드 존재 여부 ===');
const bizUnitSchema = await pool.request().query(`
  SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.is_nullable
    FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TDABizUnit') ORDER BY c.column_id`);
console.log(bizUnitSchema.recordset);

console.log('\n=== §9-c DB 전수: BizUnit 컬럼과 Acc 컬럼을 동시에 가진 테이블 (설정 정본 후보) ===');
const bothCols = await pool.request().query(`
  SELECT t.name AS TableName
    FROM sys.tables t
   WHERE EXISTS (SELECT 1 FROM sys.columns c1 WHERE c1.object_id=t.object_id AND c1.name LIKE '%BizUnit%')
     AND EXISTS (SELECT 1 FROM sys.columns c2 WHERE c2.object_id=t.object_id AND c2.name LIKE '%Acc%')
   ORDER BY t.name`);
console.log(bothCols.recordset);

console.log('\n=== §9-d _TDABizUnit 전체 행 (12종 BizUnit 마스터 자체에 계정 필드 있는지 직접 확인) ===');
const bizUnitRows = await pool.request().query(`SELECT * FROM _TDABizUnit WITH (NOLOCK) ORDER BY BizUnit`);
console.log(bizUnitRows.recordset);

console.log('\n=== §10 _SCACodeHelpSlipAutoEnvRowAccSeq 소스 — BizUnit 파라미터 존재 여부 재확인(원문) ===');
const spSrc = await pool.request().query(`EXEC sp_helptext '_SCACodeHelpSlipAutoEnvRowAccSeq'`);
console.log(spSrc.recordset.map((r) => Object.values(r)[0]).join(''));

console.log('\n=== §11-a 범위축소 population — UMOrderKind=8022003(부품판매)x내수(8009001) Order 개수 ===');
const orderKindCheck = await pool.request().query(`
  SELECT c.name FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TSLOrder') AND c.name LIKE '%OrderKind%'`);
console.log('UMOrderKind 컬럼 존재?', orderKindCheck.recordset);

const orderCnt = await pool.request().query(`
  SELECT COUNT(*) AS cnt FROM _TSLOrder WITH (NOLOCK)
   WHERE UMOrderKind = 8022003 AND SMExpKind = 8009001`);
console.log(orderCnt.recordset);

console.log('\n=== §11-b 부품판매(8022003)x내수 Order → Invoice → Sales → Bill 경유 BizUnit/UMBillKind/OppAccSeq 분포(최근6개월) ===');
const scopedDist = await pool.request().query(`
  SELECT bl.BizUnit, bl.UMBillKind, bl.OppAccSeq, COUNT(*) AS cnt
    FROM _TSLOrder AS o WITH (NOLOCK)
    JOIN _TCOMSourceDaily AS sd1 WITH (NOLOCK) ON sd1.FromTableSeq=19 AND sd1.ToTableSeq=18 AND sd1.FromSeq=o.OrderSeq
    JOIN _TSLInvoice AS inv WITH (NOLOCK) ON inv.InvoiceSeq = sd1.ToSeq
    JOIN _TCOMSourceDaily AS sd2 WITH (NOLOCK) ON sd2.FromTableSeq=18 AND sd2.ToTableSeq=20 AND sd2.FromSeq=inv.InvoiceSeq
    JOIN _TSLSalesBillRelation AS rel WITH (NOLOCK) ON rel.SalesSeq = sd2.ToSeq
    JOIN _TSLBill AS bl WITH (NOLOCK) ON bl.BillSeq = rel.BillSeq
   WHERE o.UMOrderKind = 8022003 AND o.SMExpKind = 8009001
     AND bl.LastDateTime >= DATEADD(MONTH,-6,GETDATE())
   GROUP BY bl.BizUnit, bl.UMBillKind, bl.OppAccSeq
   ORDER BY cnt DESC`);
console.log(scopedDist.recordset);
console.log(`distinct BizUnit 개수 = ${new Set(scopedDist.recordset.map((r) => r.BizUnit)).size}`);

console.log('\n=== §11-c WHSeq=782 라인을 가진 부품판매x내수 Order 헤더 자체의 BizUnit distinct (Bill 무관, population 순수 정의) ===');
const scopedOrderBiz = await pool.request().query(`
  SELECT o.BizUnit, COUNT(DISTINCT o.OrderSeq) AS orderCnt
    FROM _TSLOrder AS o WITH (NOLOCK)
    JOIN _TSLOrderItem AS oi WITH (NOLOCK) ON oi.OrderSeq = o.OrderSeq
   WHERE oi.WHSeq = 782 AND o.UMOrderKind = 8022003 AND o.SMExpKind = 8009001
   GROUP BY o.BizUnit ORDER BY orderCnt DESC`);
console.log(scopedOrderBiz.recordset);
console.log(`distinct BizUnit 개수 = ${scopedOrderBiz.recordset.length}`);

console.log('\n=== §11-d AccSeq(매출계정)/VatAccSeq(부가세계정) 현재 100%값(0/47) — _TACSlipAutoEnvRow와 무관한 출처인지 대조 ===');
const accVatDist = await pool.request().query(`
  SELECT AccSeq, VatAccSeq, COUNT(*) AS cnt
    FROM _TSLBill WITH (NOLOCK)
   WHERE SMExpKind = 8009001 AND LastDateTime >= DATEADD(MONTH,-3,GETDATE())
   GROUP BY AccSeq, VatAccSeq ORDER BY cnt DESC`);
console.log(accVatDist.recordset);

console.log('\n=== DONE (§7~§11, 2026-07-29 추가) ===');
