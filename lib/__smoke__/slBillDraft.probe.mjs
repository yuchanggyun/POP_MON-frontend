/**
 * frontend/lib/__smoke__/slBillDraft.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/slBillDraft.probe.mjs
 * 부품판매 Phase 4 Task 1: 세금계산서(3569) 관련 READ-ONLY probe 4종. DML 0건(SELECT/EXEC 조회SP/sp_helptext만).
 * 산출: docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md 의 근거 덤프.
 * 선행 자산: docs/erp-sl-parts-auto/probes/screen_3569_bill.md (P0), _raw_3569_dump.txt
 */
import { getPool, sql } from '../db.mjs';
import { escapeXml } from '../ksXml.mjs';

const pool = await getPool();

function buildEnvelope1Row(blockName, fields) {
  const inner = Object.entries(fields).map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`).join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

async function execReadOnly(spName, blockName, fields, serviceSeq, workingTag, pgmSeq) {
  const xml = buildEnvelope1Row(blockName, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), workingTag ?? '');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, pgmSeq ?? 0);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}

// ============================================================
// STEP 1: SourceDaily 상충 해소 (최우선)
// ============================================================

// ①-a _TCOMProgTable 전 행 덤프 — 진행연결 테이블 코드 레지스트리
const progTable = await pool.request().query(`
  SELECT ProgTableSeq, ProgTableName, ProgTableKorName,
         ProgTableSeqColumn, ProgTableSerlColumn, ProgTableSubSerlColumn,
         ProgTableQtyColumn, ProgTableSTDQtyColumn, ProgTableAmtColumn, ProgTableVATColumn
    FROM _TCOMProgTable WITH (NOLOCK)
   ORDER BY ProgTableSeq`);
console.log('=== ①-a _TCOMProgTable 전 행 (%d건) ===', progTable.recordset.length);
for (const r of progTable.recordset) {
  console.log(r.ProgTableSeq, '|', r.ProgTableName, '|', r.ProgTableKorName,
    '| Seq', r.ProgTableSeqColumn, 'Serl', r.ProgTableSerlColumn, 'SubSerl', r.ProgTableSubSerlColumn);
}
console.log('\n--- Bill 관련 명시적 검색 (ProgTableName LIKE %Bill%) ---');
for (const r of progTable.recordset) {
  if (/bill/i.test(r.ProgTableName || '')) console.log('BILL MATCH:', JSON.stringify(r));
}
if (!progTable.recordset.some((r) => /bill/i.test(r.ProgTableName || ''))) {
  console.log('(Bill 계열 ProgTableName 0건 확인)');
}

// ①-b 최근 _TSLBill 표본 50건+ (LastDateTime 최신순)
const recentBills = await pool.request().query(`
  SELECT TOP 60 CompanySeq, BillSeq, BillNo, BillDate, SMExpKind, SMBillType, UMBillKind, LastDateTime
    FROM _TSLBill WITH (NOLOCK)
   ORDER BY LastDateTime DESC`);
console.log('\n=== ①-b 최근 _TSLBill 표본 (%d건) ===', recentBills.recordset.length);
console.log(recentBills.recordset.slice(0, 5));
const billSeqs = recentBills.recordset.map((r) => r.BillSeq);

// ①-c 이 표본의 BillSeq가 _TCOMSourceDaily에 ToSeq 로 존재하는지 (ToTableSeq 분포)
const billSeqCsv = billSeqs.join(',');
if (billSeqCsv) {
  const toLink = await pool.request().query(`
    SELECT ToTableSeq, COUNT(*) AS cnt
      FROM _TCOMSourceDaily WITH (NOLOCK)
     WHERE ToSeq IN (${billSeqCsv})
     GROUP BY ToTableSeq ORDER BY cnt DESC`);
  console.log('\n=== ①-c 표본 BillSeq가 ToSeq로 등장하는 _TCOMSourceDaily 행의 ToTableSeq 분포 ===');
  console.log(toLink.recordset.length ? toLink.recordset : '(0건 — 표본 BillSeq가 ToSeq로 전무)');

  // ①-d 같은 표본이 FromSeq 로 존재하는지 (Bill이 후속 진행의 "원천"인 경우)
  const fromLink = await pool.request().query(`
    SELECT FromTableSeq, COUNT(*) AS cnt
      FROM _TCOMSourceDaily WITH (NOLOCK)
     WHERE FromSeq IN (${billSeqCsv})
     GROUP BY FromTableSeq ORDER BY cnt DESC`);
  console.log('\n=== ①-d 표본 BillSeq가 FromSeq로 등장하는 _TCOMSourceDaily 행의 FromTableSeq 분포 ===');
  console.log(fromLink.recordset.length ? fromLink.recordset : '(0건 — 표본 BillSeq가 FromSeq로 전무)');
}

// ①-e 대조군: 같은 표본의 원천 SalesSeq(= _TSLSalesBillRelation 역추적)가 ToTableSeq=20(_TSLSales)으로 걸리는지
//     (P0 dump L2694 근거: `B.ToTableSeq = 20 AND B.ToSeq = A.SalesSeq` — 20=_TSLSales 코드로 이미 실측된 상수)
if (billSeqCsv) {
  const relSample = await pool.request().query(`
    SELECT TOP 60 R.CompanySeq, R.BillSeq, R.SalesSeq, R.SalesSerl
      FROM _TSLSalesBillRelation R WITH (NOLOCK)
     WHERE R.BillSeq IN (${billSeqCsv})`);
  console.log('\n=== ①-e 표본 Bill의 _TSLSalesBillRelation 매칭 (%d건) ===', relSample.recordset.length);
  console.log(relSample.recordset.slice(0, 10));
  const salesSeqs = [...new Set(relSample.recordset.map((r) => r.SalesSeq))];
  if (salesSeqs.length) {
    const salesLink = await pool.request().query(`
      SELECT ToTableSeq, COUNT(*) AS cnt
        FROM _TCOMSourceDaily WITH (NOLOCK)
       WHERE ToSeq IN (${salesSeqs.join(',')})
       GROUP BY ToTableSeq ORDER BY cnt DESC`);
    console.log('\n=== ①-e-2 같은 표본의 SalesSeq가 ToSeq로 등장하는 ToTableSeq 분포 (대조군 — 20=_TSLSales 기대) ===');
    console.log(salesLink.recordset);
  } else {
    console.log('(표본 Bill 전부가 _TSLSalesBillRelation 매칭 0건 — 명세서 연결 없는 단독생성 Bill 표본일 가능성)');
  }
}

// ①-f 최근 SourceDaily 전체에서 distinct ToTableSeq/FromTableSeq 값 (표본 편향 배제, 최근 N일)
const distinctCodes = await pool.request().query(`
  SELECT TOP 200 ToTableSeq, FromTableSeq, COUNT(*) AS cnt
    FROM _TCOMSourceDaily WITH (NOLOCK)
   GROUP BY ToTableSeq, FromTableSeq
   ORDER BY cnt DESC`);
console.log('\n=== ①-f _TCOMSourceDaily 전체 (From,To)TableSeq 조합 분포 TOP 200 ===');
for (const r of distinctCodes.recordset) console.log(r.FromTableSeq, '->', r.ToTableSeq, '|', r.cnt);

// ①-g 우연 매칭 가설 검증 — ①-c에서 나온 ToTableSeq(19=_TSLOrderItem 등)가 BillSeq 수치와 우연히 겹치는 것인지,
//     실제로 그 ToSeq에 해당하는 진짜 엔티티(_TSLOrder 등)가 존재하는지 직접 대조
if (billSeqCsv) {
  const coincidence = await pool.request().query(`
    SELECT D.ToTableSeq, D.ToSeq, D.FromTableSeq, D.FromSeq,
           CASE WHEN O.OrderSeq IS NOT NULL THEN 1 ELSE 0 END AS RealOrderExists
      FROM _TCOMSourceDaily D WITH (NOLOCK)
      LEFT JOIN _TSLOrder O WITH (NOLOCK) ON O.CompanySeq = D.CompanySeq AND O.OrderSeq = D.ToSeq
     WHERE D.ToSeq IN (${billSeqCsv}) AND D.ToTableSeq = 19`);
  console.log('\n=== ①-g 우연매칭 검증: ToTableSeq=19(=_TSLOrderItem) 매칭 행 중 실제 _TSLOrder 존재 비율 ===');
  const total = coincidence.recordset.length;
  const real = coincidence.recordset.filter((r) => r.RealOrderExists === 1).length;
  console.log(`총 ${total}행 중 실제 _TSLOrder 존재 = ${real}행 (${total ? ((real / total) * 100).toFixed(1) : 0}%)`);
  console.log(coincidence.recordset.slice(0, 5));

  // 등록되지 않은 코드(21/22/44/66 등 Bill 인접 미사용 번호)가 실제로 쓰이고 있는지 전수 확인
  const unusedCodes = await pool.request().query(`
    SELECT DISTINCT ToTableSeq FROM _TCOMSourceDaily WITH (NOLOCK) WHERE ToTableSeq IN (21,22,44,66,71,72,73,74,75,76,77,78,79,80)
    UNION
    SELECT DISTINCT FromTableSeq FROM _TCOMSourceDaily WITH (NOLOCK) WHERE FromTableSeq IN (21,22,44,66,71,72,73,74,75,76,77,78,79,80)`);
  console.log('\n=== ①-g-2 _TComProgTable 미등재 인접코드(21/22/44/66 등)가 SourceDaily에 실사용되는지 ===');
  console.log(unusedCodes.recordset.length ? unusedCodes.recordset : '(0건 — 미등재 코드는 SourceDaily에서도 전혀 쓰이지 않음)');
}

// ============================================================
// STEP 2: m6 점프조회 실측 (svc 2327 m6)
// ============================================================

// ②-a svc 2327 MethodSeq=6 KWF 체인 식별
const m6Chain = await pool.request().query(`
  SELECT k.OrderSeq, k.ProcessServiceSeq, k.ProcessMethodSeq, s.SortSeq, q.SqlScriptID
    FROM EVDMCommon.dbo._TCAServiceMethodKWF k WITH (NOLOCK)
    LEFT JOIN EVDMCommon.dbo._TCAServiceMethodScript s WITH (NOLOCK)
      ON s.CompanySeq = k.CompanySeq AND s.ServiceSeq = k.ProcessServiceSeq
     AND s.MethodSeq = k.ProcessMethodSeq AND s.SqlScriptSeq > 0
    LEFT JOIN EVDMCommon.dbo._TCASQLScripts q WITH (NOLOCK)
      ON q.CompanySeq = s.CompanySeq AND q.SqlScriptSeq = s.SqlScriptSeq
   WHERE k.ServiceSeq = 2327 AND k.MethodSeq = 6 AND ISNULL(k.NotUse, 0) = 0
   ORDER BY k.OrderSeq, s.SortSeq`);
console.log('\n=== ②-a svc 2327 m6 KWF 체인 ===');
for (const r of m6Chain.recordset) {
  console.log(`ord${r.OrderSeq}`, '| @ServiceSeq', r.ProcessServiceSeq, 'pm', r.ProcessMethodSeq, '| SP', r.SqlScriptID || '(Lua/미해당)');
}

// ②-b 어느 화면(PgmSeq)이 svc=2327 m6를 호출하는지 (점프 소스 화면 확인)
const m6Callers = await pool.request().query(`
  SELECT DISTINCT mi.PgmSeq, p.PgmId, p.Caption, mi.PgmMethodSeq, m.PgmMethodName
    FROM EVDMCommon.dbo._TCAPgmMethodItem mi WITH (NOLOCK)
    JOIN EVDMCommon.dbo._TCAPgm p WITH (NOLOCK) ON p.PgmSeq = mi.PgmSeq
    JOIN EVDMCommon.dbo._TCAPgmMethod m WITH (NOLOCK) ON m.PgmSeq = mi.PgmSeq AND m.PgmMethodSeq = mi.PgmMethodSeq
   WHERE mi.ServiceSeq = 2327 AND mi.MethodSeq = 6`);
console.log('\n=== ②-b svc 2327 m6 를 호출하는 화면/메서드 ===');
console.log(m6Callers.recordset);

// ②-c 실측 대상 InvoiceSeq 확보: 표본 Bill → _TSLSalesBillRelation(SalesSeq) → _TCOMSourceDaily(ToTableSeq=20, FromTableSeq=18)에서 FromSeq=InvoiceSeq 역추적
let targetInvoiceSeq = null;
if (billSeqCsv) {
  const backTrace = await pool.request().query(`
    SELECT TOP 5 D.ToSeq AS SalesSeq, D.FromSeq AS InvoiceSeq, R.BillSeq
      FROM _TSLSalesBillRelation R WITH (NOLOCK)
      JOIN _TCOMSourceDaily D WITH (NOLOCK)
        ON D.CompanySeq = R.CompanySeq AND D.ToTableSeq = 20 AND D.ToSeq = R.SalesSeq
       AND D.FromTableSeq = 18
     WHERE R.BillSeq IN (${billSeqCsv})
     ORDER BY D.FromSeq DESC`);
  console.log('\n=== ②-c 표본 Bill → SalesBillRelation → SourceDaily(From=18 Invoice) 역추적 (m6 EXEC 대상 후보) ===');
  console.log(backTrace.recordset);
  if (backTrace.recordset.length) targetInvoiceSeq = backTrace.recordset[0].InvoiceSeq;
}
console.log('\n선정된 m6 EXEC 대상 InvoiceSeq =', targetInvoiceSeq);

// ②-d 4개 SP 소스 확인 (조회성=DML 0건 확인 목적) — sp_helptext
const M6_SPS = ['_SSLInvoiceJumpQuery', '_SCOMSourceDailyJumpQuery', '_SSLInvoiceJumpCheck', '_SSLInvoiceItemJumpQuery'];
for (const sp of M6_SPS) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp.replace(/[^A-Za-z0-9_]/g, '')}'`);
  const full = src.recordset.map((x) => x.Text).join('');
  const dmlMatches = full.match(/\b(INSERT|UPDATE|DELETE|MERGE)\s+INTO?\s+(?!#)[A-Za-z_]/gi) || [];
  console.log(`\n=== ②-d ${sp} 소스 (${src.recordset.length}줄) — 비#temp DML 패턴매치 ${dmlMatches.length}건 ===`);
  if (dmlMatches.length) console.log('⚠ DML 후보:', dmlMatches);
  console.log(full);
}

// ②-e EXEC 재현 — 헤더(svc 2328) + 라인(svc 2328) READ-ONLY 실행
if (targetInvoiceSeq) {
  console.log(`\n=== ②-e EXEC _SSLInvoiceJumpQuery (헤더, @ServiceSeq=2328, InvoiceSeq=${targetInvoiceSeq}) ===`);
  const hdr = await execReadOnly('_SSLInvoiceJumpQuery', 'DataBlock1', { InvoiceSeq: targetInvoiceSeq }, 2328, '', 2002821);
  console.log(`행수: ${hdr.length}`);
  if (hdr[0]) console.log(JSON.stringify(hdr[0], null, 1));

  console.log(`\n=== ②-e EXEC _SSLInvoiceItemJumpQuery (라인, @ServiceSeq=2328, InvoiceSeq=${targetInvoiceSeq}) ===`);
  const itm = await execReadOnly('_SSLInvoiceItemJumpQuery', 'DataBlock2', { InvoiceSeq: targetInvoiceSeq }, 2328, '', 2002821);
  console.log(`행수: ${itm.length}`);
  for (const r of itm) console.log(JSON.stringify(r));

  console.log(`\n=== ②-e EXEC _SSLInvoiceJumpCheck (검증, @ServiceSeq=2328, InvoiceSeq=${targetInvoiceSeq}) ===`);
  const chk = await execReadOnly('_SSLInvoiceJumpCheck', 'DataBlock1', { InvoiceSeq: targetInvoiceSeq }, 2328, '', 2002821);
  console.log(JSON.stringify(chk));
} else {
  console.log('\n⚠ ②-e SKIP — targetInvoiceSeq 미확보(①-c/e에서 표본 Bill의 SalesBillRelation 역추적 실패)');
}

// ============================================================
// STEP 3: 클래스 실측 (SMTaxKind/SMBillType/품목 SMVatKind)
// ============================================================

// ③-a 관련 컬럼이 실제로 어느 테이블에 있는지 스키마 확인 (SMTaxKind/SMBillType/SMVatKind) — DB 전체 검색, 백업/로그/날짜접미 테이블 제외
const classCols = await pool.request().query(`
  SELECT OBJECT_NAME(c.object_id) AS TableName, c.name AS ColumnName, c.is_nullable
    FROM sys.columns c
   WHERE c.name IN ('SMTaxKind','SMBillType','SMVatKind')
     AND OBJECTPROPERTY(c.object_id, 'IsUserTable') = 1
     AND OBJECT_NAME(c.object_id) NOT LIKE '%Log'
     AND OBJECT_NAME(c.object_id) NOT LIKE '%[_]2%[0-9]'
     AND OBJECT_NAME(c.object_id) NOT LIKE '%bk%'
     AND OBJECT_NAME(c.object_id) NOT LIKE '%backup%'
     AND OBJECT_NAME(c.object_id) NOT LIKE '%Backup%'
   ORDER BY ColumnName, TableName`);
console.log('\n=== ③-a 클래스 컬럼 소속 테이블 확인 (DB 전체, 정리됨) ===');
console.log(classCols.recordset);
const hasVatKind = classCols.recordset.some((r) => r.ColumnName === 'SMVatKind' && r.TableName === '_TDAItem');

// ③-b 782 파이프라인 모집단(WHSeq=782)이 도달할 계산서 후보 — 782 창고를 실은 최근 _TSLBillItem 분포
const billItemClass = await pool.request().query(`
  SELECT TOP 60 BI.CompanySeq, BI.BillSeq, BI.BillSerl, B.SMExpKind, B.SMBillType, B.UMBillKind, B.EvidSeq
    FROM _TSLBillItem BI WITH (NOLOCK)
    JOIN _TSLBill B WITH (NOLOCK) ON B.CompanySeq = BI.CompanySeq AND B.BillSeq = BI.BillSeq
   ORDER BY B.LastDateTime DESC`);
console.log('\n=== ③-b 최근 _TSLBillItem+Bill 조인 표본 (60건, 클래스 원시값) ===');
console.log(billItemClass.recordset.slice(0, 10));

// ③-c SMBillType / UMBillKind 분포 — 국내(SMExpKind=8009001) 전체 최근 Bill
const billTypeDist = await pool.request().query(`
  SELECT SMExpKind, SMBillType, UMBillKind, COUNT(*) AS cnt
    FROM _TSLBill WITH (NOLOCK)
   WHERE LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY SMExpKind, SMBillType, UMBillKind
   ORDER BY cnt DESC`);
console.log('\n=== ③-c 최근 3개월 _TSLBill SMExpKind/SMBillType/UMBillKind 분포 ===');
console.log(billTypeDist.recordset);

// ③-d 코드명 해석 (_TDASMinor/_TDAUMinor)
const codeCsv = (arr) => [...new Set(arr)].join(',');
const smCodes = codeCsv(billTypeDist.recordset.flatMap((r) => [r.SMExpKind, r.SMBillType]).filter(Boolean));
const umCodes = codeCsv(billTypeDist.recordset.map((r) => r.UMBillKind).filter(Boolean));
if (smCodes) {
  const smNames = await pool.request().query(`SELECT MinorSeq, MinorName FROM _TDASMinor WITH (NOLOCK) WHERE MinorSeq IN (${smCodes})`);
  console.log('\n--- SM코드명 ---'); console.log(smNames.recordset);
}
if (umCodes) {
  const umNames = await pool.request().query(`SELECT MinorSeq, MinorName FROM _TDAUMinor WITH (NOLOCK) WHERE MinorSeq IN (${umCodes})`);
  console.log('\n--- UM코드명 ---'); console.log(umNames.recordset);
}

// ③-e 품목 SMVatKind 분포 — ③-a에서 _TDAItem에 실존 확인된 경우만 실행 (없으면 스킵 + 명시)
if (hasVatKind) {
  const itemVatDist = await pool.request().query(`
    SELECT I.SMVatKind, COUNT(DISTINCT I.ItemSeq) AS itemCnt
      FROM _TDAItem I WITH (NOLOCK)
     WHERE I.ItemSeq IN (
       SELECT DISTINCT ItemSeq FROM _TSLInvoiceItem WITH (NOLOCK) WHERE WHSeq = 782
         AND InvoiceSeq IN (SELECT TOP 500 InvoiceSeq FROM _TSLInvoice WITH (NOLOCK) ORDER BY InvoiceDate DESC)
     )
     GROUP BY I.SMVatKind ORDER BY itemCnt DESC`);
  console.log('\n=== ③-e WHSeq=782(부품창고) 최근 명세서 품목의 _TDAItem.SMVatKind 분포 ===');
  console.log(itemVatDist.recordset);
  if (itemVatDist.recordset.length) {
    const vatCodes = codeCsv(itemVatDist.recordset.map((r) => r.SMVatKind).filter((v) => v != null));
    if (vatCodes) {
      const vatNames = await pool.request().query(`SELECT MinorSeq, MinorName FROM _TDASMinor WITH (NOLOCK) WHERE MinorSeq IN (${vatCodes})`);
      console.log('--- SMVatKind 코드명 ---'); console.log(vatNames.recordset);
    }
  }
} else {
  console.log('\n=== ③-e SKIP — ③-a 실측 결과 _TDAItem.SMVatKind 컬럼 부재 확인 (DB 전체 검색 결과는 ③-a 참조) ===');
}

// ③-f _TSLSalesBillRelation 계약(키/행 패턴) 실측 — 이미 ①-e에서 일부 확인, 스키마+카디널리티 보강
const relSchema = await pool.request().query(`
  SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.is_nullable
    FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TSLSalesBillRelation') ORDER BY c.column_id`);
console.log('\n=== ③-f _TSLSalesBillRelation 전체 컬럼 ===');
console.log(relSchema.recordset);

const relCard = await pool.request().query(`
  SELECT COUNT(*) AS totalRows,
         COUNT(DISTINCT CAST(BillSeq AS VARCHAR) + '-' + CAST(SalesSeq AS VARCHAR)) AS distinctBillSales,
         AVG(CAST(cntPerBill AS FLOAT)) AS avgSalesSerlPerBillSales
    FROM _TSLSalesBillRelation R WITH (NOLOCK)
    CROSS APPLY (SELECT COUNT(*) AS cntPerBill FROM _TSLSalesBillRelation X WHERE X.CompanySeq=R.CompanySeq AND X.BillSeq=R.BillSeq AND X.SalesSeq=R.SalesSeq) AS Y`);
console.log('\n=== ③-f-2 _TSLSalesBillRelation 카디널리티 (Bill:Sales:SalesSerl) ===');
console.log(relCard.recordset);

// ③-g EvidSeq(증빙) 분포 — 국내(8009001) 최근 3개월 Bill의 EvidSeq 값 분포 + _TDAEvid.SMTaxKind 해석
const evidDist = await pool.request().query(`
  SELECT EvidSeq, COUNT(*) AS cnt
    FROM _TSLBill WITH (NOLOCK)
   WHERE SMExpKind = 8009001 AND LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY EvidSeq ORDER BY cnt DESC`);
console.log('\n=== ③-g 국내(8009001) 최근3개월 _TSLBill.EvidSeq 분포 ===');
console.log(evidDist.recordset);
const evidCodes = codeCsv(evidDist.recordset.map((r) => r.EvidSeq).filter((v) => v != null));
if (evidCodes) {
  const evidNames = await pool.request().query(`SELECT EvidSeq, EvidName, SMTaxKind FROM _TDAEvid WITH (NOLOCK) WHERE EvidSeq IN (${evidCodes})`);
  console.log('--- _TDAEvid(증빙마스터) EvidName + SMTaxKind ---'); console.log(evidNames.recordset);
  const taxKindCodes = codeCsv(evidNames.recordset.map((r) => r.SMTaxKind).filter((v) => v != null));
  if (taxKindCodes) {
    const taxKindNames = await pool.request().query(`SELECT MinorSeq, MinorName FROM _TDASMinor WITH (NOLOCK) WHERE MinorSeq IN (${taxKindCodes})`);
    console.log('--- SMTaxKind 코드명 ---'); console.log(taxKindNames.recordset);
  }
}

// ③-h 품목 SMVatKind 정정: _TDAItem이 아니라 _TDAItemSales — WHSeq=782 최근 명세서 품목 기준
const itemSalesVat = await pool.request().query(`
  SELECT S.SMVatKind, COUNT(DISTINCT S.ItemSeq) AS itemCnt
    FROM _TDAItemSales S WITH (NOLOCK)
   WHERE S.ItemSeq IN (
     SELECT DISTINCT ItemSeq FROM _TSLInvoiceItem WITH (NOLOCK) WHERE WHSeq = 782
       AND InvoiceSeq IN (SELECT TOP 500 InvoiceSeq FROM _TSLInvoice WITH (NOLOCK) ORDER BY InvoiceDate DESC)
   )
   GROUP BY S.SMVatKind ORDER BY itemCnt DESC`);
console.log('\n=== ③-h WHSeq=782 최근 명세서 품목의 _TDAItemSales.SMVatKind 분포 (정정: _TDAItem 아님) ===');
console.log(itemSalesVat.recordset);
const svCodes = codeCsv(itemSalesVat.recordset.map((r) => r.SMVatKind).filter((v) => v != null));
if (svCodes) {
  const svNames = await pool.request().query(`SELECT MinorSeq, MinorName FROM _TDASMinor WITH (NOLOCK) WHERE MinorSeq IN (${svCodes})`);
  console.log('--- SMVatKind 코드명 ---'); console.log(svNames.recordset);
}

// ============================================================
// STEP 4: m22 삭제 체인 원복성 (11스텝) — 미소싱 2개 SP + 전체 DML 대상 테이블 열거
// ============================================================

function extractDmlTargets(src) {
  const targets = new Set();
  const re = /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|DELETE)\s+([A-Za-z_][A-Za-z0-9_]*)/gi;
  let m;
  while ((m = re.exec(src))) {
    const tbl = m[2];
    if (!tbl.startsWith('#') && !tbl.startsWith('@')) targets.add(`${m[1].replace(/\s+/g, ' ').toUpperCase()} ${tbl}`);
  }
  return [...targets];
}

const M22_SPS = ['_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SCOMCloseItemCheck', '_SSLDeleteBillSum', '_SSLDeleteSalesSum',
  '_SCOMSourceDailySave', '_SSLBillCheck', '_SSLSalesCheck', '_SSLBillRelationDelete', '_SSLSalesDelete', '_SLGInOutDailyBatch'];
console.log('\n=== ④ m22(Delete) 11스텝 SP DML 대상 테이블 전수 (신규 소싱: _SSLBillRelationDelete/_SSLSalesDelete) ===');
for (const sp of M22_SPS) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp.replace(/[^A-Za-z0-9_]/g, '')}'`);
  const full = src.recordset.map((x) => x.Text).join('');
  const targets = extractDmlTargets(full);
  console.log(`\n--- ${sp} (${src.recordset.length}줄) DML 대상: ${targets.length ? targets.join(' | ') : '(비#temp DML 0건 — 조회/검증 전용)'}`);
  if (sp === '_SSLBillRelationDelete' || sp === '_SSLSalesDelete') {
    console.log(full); // 신규 소싱분은 전문 덤프
  }
}

// ④-b _SCOMLog/_SCOMDeleteLog 실제 대상 로그테이블 패턴 확인 (m22가 남기는 잔재 후보)
for (const sp of ['_SCOMLog', '_SCOMDeleteLog']) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp}'`);
  const full = src.recordset.map((x) => x.Text).join('');
  console.log(`\n=== ④-b ${sp} 소스 (${src.recordset.length}줄) ===`);
  console.log(full);
}

// ④-c 실제 로그 테이블 존재 확인 (_TSLBillLog/_TSLBillItemLog/_TSLSalesBillRelationLog/_TSLSalesLog/_TSLSalesItemLog)
const logTables = await pool.request().query(`
  SELECT name FROM sys.tables
   WHERE name IN ('_TSLBillLog','_TSLBillItemLog','_TSLSalesBillRelationLog','_TSLSalesLog','_TSLSalesItemLog')`);
console.log('\n=== ④-c 로그테이블 실존 확인 ===');
console.log(logTables.recordset);

// ============================================================
// STEP 5 [Phase 4 Task 3 선결 Step 0] — 미공급 필드 공급원 실측 (READ-ONLY)
// Task 2가 null로 남긴 헤더 15 + 라인 2 필드가 데스크톱 3569 화면에서 실제로 어디서 채워지는지
// 추측 없이 실측한다. 순서: (a) 3569 New/Init/GetEvid/GetBillType/AccSet 등 Lua 메서드 원문 →
// (b) _TCAPgmControls 컨트롤 기본값(DefaultValue/CodeHelpParams) → (c) Lua가 ExecuteService로 부르는
// 서버 SP(svc 4517 데이터-영업컨트롤정보가져오기) 원문 + 실제 EXEC 재현 → (d) 실데이터 분포로 교차검증.
// ============================================================

// ⑤-a 3569 메서드 인벤토리 — New(1)/Init(4)/GetEvid(25)/GetBillType(26)/GetAssetAccKind(27)/
//     GetTaxUnit(28)/AccSet(38)/ExRateDlg 인접(39)/SS2CHAfter류(37) Lua 원문 전수
const targetMethods = [1, 4, 25, 26, 27, 28, 38, 39, 37];
console.log('\n\n=== ⑤-a 3569 New/Init/GetEvid/GetBillType/GetAssetAccKind/GetTaxUnit/AccSet Lua 원문 ===');
for (const m of targetMethods) {
  const items = await pool.request().query(`
    SELECT mi.ExecuteSeq, mi.PgmMethodType, mi.PgmMethodScript, mi.ServiceSeq, mi.MethodSeq
      FROM EVDMCommon.dbo._TCAPgmMethodItem mi WITH (NOLOCK)
     WHERE mi.PgmSeq = 3569 AND mi.PgmMethodSeq = ${m}
     ORDER BY mi.ExecuteSeq`);
  console.log(`\n--- m${m} (${items.recordset.length}개 스텝) ---`);
  for (const r of items.recordset) {
    console.log(`  ex${r.ExecuteSeq} type=${r.PgmMethodType} svc=${r.ServiceSeq} methodSeq=${r.MethodSeq}`);
    if (r.PgmMethodScript) console.log(r.PgmMethodScript);
  }
}

// ⑤-b _TCAPgmControls 전체 — 미공급 17필드(헤더15+라인2)의 컨트롤 기본값/콤보/코드도움 파라미터
const missingFieldNames = ['BillDate', 'SMBillType', 'UMBillKind', 'Gwon', 'Ho', 'FundArrangeDate',
  'PrnReqDate', 'SMBilling', 'IsPrint', 'IsDate', 'IsCust', 'EvidSeq', 'AccSeq', 'VatAccSeq', 'OppAccSeq',
  'BillPrtDate', 'KorPrice'];
const ctrls = await pool.request().query(`
  SELECT ControlName, ControlType, DataFieldName, DefaultValue, IsCombo, CodeHelpParams, DataBlock
    FROM EVDMCommon.dbo._TCAPgmControls WITH (NOLOCK)
   WHERE PgmSeq = 3569
   ORDER BY DataFieldName`);
console.log('\n\n=== ⑤-b _TCAPgmControls(3569) 전체 (컨트롤명/타입/필드/기본값/콤보/코드도움) ===');
for (const r of ctrls.recordset) console.log(JSON.stringify(r));
console.log('\n--- (참고) AccSeq/AccName 전용 컨트롤 존재 여부: 위 목록에 없으면 = 이 화면에 헤더 AccSeq 입력 UI 자체가 없음 ---');

// ⑤-c fn* 공용 Lua 함수(_TCALuaScripts) 원문 — Init/GetXXX가 호출하는 실제 서버 SP 식별
const fnNames = ['fnSLGetExpKindBillType', 'fnSLGetBillTypeEvid', 'fnSLGetAssetAccKind', 'fnSLGetDeptTaxUnit'];
console.log('\n\n=== ⑤-c 공용 Lua 함수(_TCALuaScripts) 원문 — ExecuteService(svc,method) 식별 ===');
for (const name of fnNames) {
  const hit = await pool.request().query(`
    SELECT LuaScriptSeq, LuaScriptName, LuaScript FROM EVDMCommon.dbo._TCALuaScripts WITH (NOLOCK)
     WHERE LuaScript LIKE '%function ${name}%'`);
  for (const r of hit.recordset) {
    console.log(`\n--- LuaScriptSeq=${r.LuaScriptSeq} (${r.LuaScriptName}) ---`);
    console.log(r.LuaScript);
  }
}

// ⑤-d svc 4517("데이터-영업컨트롤정보가져오기") 메서드 인벤토리 + SP 매핑
const svc4517 = await pool.request().query(`
  SELECT MethodSeq, MethodName FROM EVDMCommon.dbo._TCAServiceMethod WITH (NOLOCK) WHERE ServiceSeq=4517 ORDER BY MethodSeq`);
console.log('\n\n=== ⑤-d svc 4517 메서드 인벤토리 ===');
console.log(svc4517.recordset);
const svc4517Scripts = await pool.request().query(`
  SELECT s.MethodSeq, q.SqlScriptID
    FROM EVDMCommon.dbo._TCAServiceMethodScript s WITH (NOLOCK)
    LEFT JOIN EVDMCommon.dbo._TCASQLScripts q WITH (NOLOCK) ON q.CompanySeq=s.CompanySeq AND q.SqlScriptSeq=s.SqlScriptSeq
   WHERE s.ServiceSeq=4517 AND s.MethodSeq IN (2,3,5,6) ORDER BY s.MethodSeq`);
console.log('svc 4517 m2/3/5/6 → SP:', svc4517Scripts.recordset);

// ⑤-e _SSLGetExpKindBillType/_SSLGetBillTypeEvid 소스 + 실제 EXEC 재현(READ-ONLY, 782 population 값)
for (const sp of ['_SSLGetExpKindBillType', '_SSLGetBillTypeEvid']) {
  const src = await pool.request().query(`EXEC sp_helptext '${sp}'`);
  console.log(`\n\n=== ⑤-e ${sp} 소스 (${src.recordset.length}줄) ===`);
  console.log(src.recordset.map((x) => x.Text).join(''));
}
const expKindResult = await execReadOnly('_SSLGetExpKindBillType', 'DataBlock1', { SMExpKind: 8009001 }, 4517, '', 3569);
console.log('\n=== ⑤-e EXEC _SSLGetExpKindBillType SMExpKind=8009001(782 population 값) ===');
console.log('UMBillType(SMBillType) =', expKindResult[0]?.UMBillType, '| Name =', expKindResult[0]?.UMBillTypeName);
const billTypeForEvid = expKindResult[0]?.UMBillType;
const evidResult = await execReadOnly('_SSLGetBillTypeEvid', 'DataBlock1', { UMBillType: billTypeForEvid }, 4517, '', 3569);
console.log(`\n=== ⑤-e EXEC _SSLGetBillTypeEvid UMBillType=${billTypeForEvid} ===`);
console.log('EvidSeq =', evidResult[0]?.EvidSeq, '| Name =', evidResult[0]?.EvidName);

// ⑤-f _TDASMinorValue 근거 테이블 원문 — SMExpKind→SMBillType 영세판정 스위치, SMBillType→Evid 매핑
const mvExpKind = await pool.request().query(`
  SELECT MinorSeq, Serl, ValueText, ValueSeq FROM _TDASMinorValue WITH (NOLOCK)
   WHERE CompanySeq=1 AND MajorSeq=8026 AND Serl=1004 ORDER BY MinorSeq`);
console.log('\n\n=== ⑤-f _TDASMinorValue MajorSeq=8026 Serl=1004 (SMExpKind 8009002/8009003만 영세, 그 외 전부 일반 분기) ===');
console.log(mvExpKind.recordset);
const mvEvid = await pool.request().query(`
  SELECT MinorSeq, Serl, ValueText, ValueSeq FROM _TDASMinorValue WITH (NOLOCK)
   WHERE CompanySeq=1 AND MinorSeq=${billTypeForEvid ?? 8026001} AND Serl=1003`);
console.log(`\n=== ⑤-f _TDASMinorValue MinorSeq=${billTypeForEvid ?? 8026001} Serl=1003 (SMBillType→EvidSeq) ===`);
console.log(mvEvid.recordset);

// ⑤-g UMBillKind(청구유형) COMBO_FIRST 판정 — _TDAUMinor 그룹 8027 정렬(MinorSort 오름차순 최솟값)
const umMinor = await pool.request().query(`
  SELECT DISTINCT MinorSeq, MinorName, MinorSort FROM _TDAUMinor WITH (NOLOCK)
   WHERE MinorSeq BETWEEN 8027001 AND 8027999 ORDER BY MinorSort, MinorSeq`);
console.log('\n\n=== ⑤-g _TDAUMinor 그룹 8027(UMBillKind) 정렬 — COMBO_FIRST 판정 근거 ===');
console.log(umMinor.recordset.slice(0, 5));

// ⑤-h 실데이터 교차검증 — AccSeq/VatAccSeq/OppAccSeq 분포(782 population과 동일 모집단 SMExpKind=8009001),
//     IsPrint 분포, KorPrice 0/비0 분포
const accDist = await pool.request().query(`
  SELECT AccSeq, VatAccSeq, OppAccSeq, COUNT(*) AS cnt
    FROM _TSLBill WITH (NOLOCK)
   WHERE SMExpKind = 8009001 AND LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY AccSeq, VatAccSeq, OppAccSeq ORDER BY cnt DESC`);
console.log('\n\n=== ⑤-h _TSLBill AccSeq/VatAccSeq/OppAccSeq 분포(내수, 최근3개월) — AccSeq/VatAccSeq 상수성, OppAccSeq 비상수성 확인 ===');
console.log(accDist.recordset);

const isPrintDist = await pool.request().query(`
  SELECT IsPrint, COUNT(*) AS cnt FROM _TSLBill WITH (NOLOCK)
   WHERE SMExpKind = 8009001 AND LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY IsPrint ORDER BY cnt DESC`);
console.log('\n=== ⑤-h _TSLBill.IsPrint 분포(내수, 최근3개월) ===');
console.log(isPrintDist.recordset);

const korPriceDist = await pool.request().query(`
  SELECT CASE WHEN BI.KorPrice = 0 THEN '0' ELSE 'nonzero' END AS bucket, COUNT(*) AS cnt
    FROM _TSLBillItem BI WITH (NOLOCK)
    JOIN _TSLBill B WITH (NOLOCK) ON B.CompanySeq=BI.CompanySeq AND B.BillSeq=BI.BillSeq
   WHERE B.SMExpKind = 8009001 AND B.LastDateTime >= DATEADD(MONTH, -3, GETDATE())
   GROUP BY CASE WHEN BI.KorPrice = 0 THEN '0' ELSE 'nonzero' END`);
console.log('\n=== ⑤-h _TSLBillItem.KorPrice 0/비0 분포(내수, 최근3개월) ===');
console.log(korPriceDist.recordset);

// ⑤-i m36(DateChange) Lua 원문 — BillPrtDate(item) = BillDate(header) 전파 확인
const dateChange = await pool.request().query(`
  SELECT mi.ExecuteSeq, mi.PgmMethodScript
    FROM EVDMCommon.dbo._TCAPgmMethodItem mi WITH (NOLOCK)
   WHERE mi.PgmSeq = 3569 AND mi.PgmMethodSeq = 36 AND mi.PgmMethodScript LIKE '%BillPrtDate%'
   ORDER BY mi.ExecuteSeq`);
console.log('\n\n=== ⑤-i m36(DateChange) BillPrtDate 전파 Lua 원문 (헤더BillDate → 라인BillPrtDate) ===');
for (const r of dateChange.recordset) console.log(r.PgmMethodScript);

// ⑤-j _SSLBillCheck 체크1 가드 원문 재확인 — FundArrangeDate=''일 때 가드가 미발화함을 원문으로 재확인
// (§3 채번 가드와 별개, 여기서는 미공급 필드 blank 안전성만 확인 목적 — 발췌 재조회)
const billCheckGuard = await pool.request().query(`EXEC sp_helptext '_SSLBillCheck'`);
const billCheckFull = billCheckGuard.recordset.map((x) => x.Text).join('');
const guardLine = billCheckFull.split('\n').find((l) => l.includes('FundArrangeDate') && l.includes('BillDate >'));
console.log('\n\n=== ⑤-j _SSLBillCheck 체크1(자금예정일) 가드 원문 — FundArrangeDate 빈값 시 미발화 확인 ===');
console.log(guardLine ?? '(원문에서 해당 라인 미검출 — 수동 확인 필요)');

// ============================================================
// STEP 6 [Phase 4 Task 3 리뷰반영] — Critical 1: Sales 라인 필수필드 가드 재확인 (READ-ONLY)
// 리뷰 주장(코드리뷰) 원문 재검증: _SSLSalesItemCheck 필수데이터체크는 SalesSeq IS NULL만 검사하고,
// _SSLSalesItemSave INSERT는 전 컬럼 ISNULL(...,0)/ISNULL(...,'')로 래핑돼 있어 ItemSeq/WHSeq 미공급이
// 조용히 0으로 커밋된다는 주장을 sp_helptext로 직접 재조회해 확인한다(추측 금지).
// ============================================================
console.log('\n\n=== ⑥-a _SSLSalesItemCheck 원문 재조회 — "필수데이터체크" 섹션이 SalesSeq IS NULL만 검사하는지 확인 ===');
const itemCheckSrc = await pool.request().query(`EXEC sp_helptext '_SSLSalesItemCheck'`);
const itemCheckFull = itemCheckSrc.recordset.map((x) => x.Text).join('');
const requiredCheckIdx = itemCheckFull.indexOf('필수데이터체크');
console.log(itemCheckFull.slice(requiredCheckIdx, requiredCheckIdx + 700));

console.log('\n=== ⑥-b _SSLSalesItemCheck 체크1(WHSeq 게이트) 원문 — ISNULL(C.WHSeq,0)<>0 미발화 조건 확인 ===');
const wh0Idx = itemCheckFull.indexOf('매출대기창고가 없는 창고일때');
console.log(itemCheckFull.slice(wh0Idx, wh0Idx + 500));

console.log('\n=== ⑥-c _SSLSalesItemSave INSERT 원문 재조회 — ISNULL(...,0)/ISNULL(...,\'\') 래핑 확인 ===');
const itemSaveSrc = await pool.request().query(`EXEC sp_helptext '_SSLSalesItemSave'`);
const itemSaveFull = itemSaveSrc.recordset.map((x) => x.Text).join('');
const insertIdx = itemSaveFull.indexOf('INSERT INTO _TSLSalesItem');
console.log(itemSaveFull.slice(insertIdx, insertIdx + 1400));

// ⑥-d _TSLSalesItem 스키마 — NOT NULL(기본값 없음) 컬럼 전수 + 최근 500행 zero/blank-rate 실측
console.log('\n\n=== ⑥-d _TSLSalesItem NOT NULL(기본값 없음) 컬럼 전수 ===');
const salesItemCols = await pool.request().query(`
  SELECT c.name, TYPE_NAME(c.user_type_id) AS type, c.is_nullable, dc.definition AS default_def
    FROM sys.columns c
    LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
   WHERE c.object_id = OBJECT_ID('_TSLSalesItem')
   ORDER BY c.column_id`);
for (const r of salesItemCols.recordset) {
  if (!r.is_nullable && !r.default_def) console.log(' ', r.name, r.type);
}

const recentItems = await pool.request().query(`
  SELECT TOP 500 ItemSeq, UnitSeq, STDUnitSeq, STDQty, WHSeq, LotNo, SerialNo, MngSalesSerl, IsSetItem
    FROM _TSLSalesItem WITH (NOLOCK)
   ORDER BY LastDateTime DESC`);
const rItems = recentItems.recordset;
const zeroRate = (key) => `${rItems.filter((r) => Number(r[key]) === 0 || r[key] === null).length}/${rItems.length}`;
const blankRate = (key) => `${rItems.filter((r) => (r[key] ?? '').toString().trim() === '').length}/${rItems.length}`;
console.log('\n=== ⑥-e 최근 500행 실측 분포(0-불가 5종 vs 빈문자열 허용 2종 vs 가드불필요 2종 판정 근거) ===');
console.log('ItemSeq 0/NULL:', zeroRate('ItemSeq'), '| UnitSeq:', zeroRate('UnitSeq'), '| STDUnitSeq:', zeroRate('STDUnitSeq'));
console.log('STDQty 0/NULL:', zeroRate('STDQty'), '| WHSeq:', zeroRate('WHSeq'));
console.log('LotNo blank:', blankRate('LotNo'), '| SerialNo blank:', blankRate('SerialNo'));
console.log('MngSalesSerl 0/NULL:', zeroRate('MngSalesSerl'), '| IsSetItem distinct values:', [...new Set(rItems.map((r) => r.IsSetItem))]);

// ============================================================
// STEP 7 [Phase 4 Task 3 리뷰반영] — 잠재 Critical 2: 기존 SalesSeq 재사용 여부 규명 (READ-ONLY)
// 브리프 3항: ① P2(명세서저장)/P3(출고확정) 체인에 _TSLSales 생성 스텝이 있는지(코드 감사, 이 스크립트는
// 그 감사의 실데이터 대응증거만 낸다) ② 운영 실데이터 SalesSeq 분포/명세서 시점 존재여부
// ③ 3569 Lua가 기존 SalesSeq를 어떻게 판별하는지(JumpIn m23).
// ============================================================
console.log('\n\n=== ⑦-a 3569 PgmMethodSeq=23(JumpIn) Lua 원문 — fltSalesSeq/fltBillSeq 재사용 판별 로직 ===');
const jumpIn = await pool.request().query(`
  SELECT ExecuteSeq, PgmMethodScript FROM EVDMCommon.dbo._TCAPgmMethodItem WITH (NOLOCK)
   WHERE PgmSeq = 3569 AND PgmMethodSeq = 23 ORDER BY ExecuteSeq`);
for (const r of jumpIn.recordset) {
  console.log(`--- ex${r.ExecuteSeq} ---`);
  console.log(r.PgmMethodScript);
}

console.log('\n=== ⑦-b BillSeq↔SalesSeq 카디널리티 — 1 SalesSeq가 2개 이상 BillSeq에 연결된 사례(과거 재생성 이력 시사) ===');
const multiBill = await pool.request().query(`
  SELECT TOP 20 SalesSeq, COUNT(DISTINCT BillSeq) AS distinctBills
    FROM _TSLSalesBillRelation WITH (NOLOCK)
   WHERE CompanySeq = 1
   GROUP BY SalesSeq
   HAVING COUNT(DISTINCT BillSeq) > 1
   ORDER BY distinctBills DESC`);
console.log(multiBill.recordset);

console.log('\n=== ⑦-c 최근 출고확정 명세서 200건 표본 — SourceDaily(18→20)가 "살아있는" _TSLSales로 이어지는 비율 ===');
const invSample = await pool.request().query(`
  SELECT TOP 200 InvoiceSeq FROM _TSLInvoice WITH (NOLOCK)
   WHERE CompanySeq = 1 AND IsDelvCfm = '1'
   ORDER BY LastDateTime DESC`);
const invoiceSeqs = invSample.recordset.map((r) => r.InvoiceSeq);
if (invoiceSeqs.length) {
  const csv = invoiceSeqs.join(',');
  const rawLinks = await pool.request().query(`
    SELECT DISTINCT SD.FromSeq AS InvoiceSeq, SD.ToSeq AS SalesSeq
      FROM _TCOMSourceDaily SD WITH (NOLOCK)
     WHERE SD.CompanySeq = 1 AND SD.FromTableSeq = 18 AND SD.ToTableSeq = 20 AND SD.FromSeq IN (${csv})`);
  const liveLinks = await pool.request().query(`
    SELECT DISTINCT SD.FromSeq AS InvoiceSeq, SD.ToSeq AS SalesSeq
      FROM _TCOMSourceDaily SD WITH (NOLOCK)
      JOIN _TSLSales S WITH (NOLOCK) ON S.CompanySeq = SD.CompanySeq AND S.SalesSeq = SD.ToSeq
     WHERE SD.CompanySeq = 1 AND SD.FromTableSeq = 18 AND SD.ToTableSeq = 20 AND SD.FromSeq IN (${csv})`);
  console.log(`표본 ${invoiceSeqs.length}건 중 SourceDaily 원시링크(고아 포함): ${new Set(rawLinks.recordset.map((r) => r.InvoiceSeq)).size}건`);
  console.log(`그 중 실제 _TSLSales(살아있는 레코드)로 이어지는 InvoiceSeq: ${liveLinks.recordset.length}건`);

  const liveSalesSeqs = [...new Set(liveLinks.recordset.map((r) => r.SalesSeq))];
  if (liveSalesSeqs.length) {
    const csv2 = liveSalesSeqs.join(',');
    const liveWithBill = await pool.request().query(`
      SELECT DISTINCT R.SalesSeq
        FROM _TSLSalesBillRelation R WITH (NOLOCK)
        JOIN _TSLBill B WITH (NOLOCK) ON B.CompanySeq = R.CompanySeq AND B.BillSeq = R.BillSeq
       WHERE R.CompanySeq = 1 AND R.SalesSeq IN (${csv2})`);
    console.log(`그 중 실제 _TSLBill까지 살아있게 연결된 SalesSeq: ${liveWithBill.recordset.length}/${liveSalesSeqs.length}`
      + (liveWithBill.recordset.length === liveSalesSeqs.length
        ? ' — 전부 일치(Sales-only-no-Bill 0건, 가설 b 지지)'
        : ' — 불일치 존재(아래 상세 확인 필요)'));
  }

  // 원시링크에는 있으나 살아있는 링크에는 없는 사례(=고아, 과거 삭제된 Bill의 SourceDaily 잔재) 표본 확인
  const rawSet = new Set(rawLinks.recordset.map((r) => `${r.InvoiceSeq}:${r.SalesSeq}`));
  const liveSet = new Set(liveLinks.recordset.map((r) => `${r.InvoiceSeq}:${r.SalesSeq}`));
  const orphanSample = [...rawSet].filter((k) => !liveSet.has(k)).slice(0, 5);
  console.log('원시링크엔 있으나 살아있는 Sales가 아닌 표본(최대 5) — 과거 m22 삭제 후 SourceDaily 미역전 잔재:', orphanSample);
  if (orphanSample.length) {
    const orphanSalesSeqs = orphanSample.map((k) => k.split(':')[1]).join(',');
    const orphanCheck = await pool.request().query(`
      SELECT SalesSeq FROM _TSLSales WITH (NOLOCK) WHERE CompanySeq=1 AND SalesSeq IN (${orphanSalesSeqs})`);
    console.log(`  → 이 SalesSeq들의 _TSLSales 실존 여부: ${orphanCheck.recordset.length}건 실존(0이어야 "고아" 확정)`);
  }
} else {
  console.log('(출고확정 명세서 표본 0건 — 재확인 필요)');
}

process.exit(0);
