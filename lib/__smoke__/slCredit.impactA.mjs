// frontend/lib/__smoke__/slCredit.impactA.mjs
// A안(여신한도 마스터 운영) 영향도 실측 — READ-ONLY (SELECT + #temp + EXEC _SCOMProgressTracking).
// 실행: cd frontend && node lib/__smoke__/slCredit.impactA.mjs
//
// 목적: 현재 한도 미등록(= _SSLCustCreditLimitCheck가 검사 자체를 skip)인 활성 거래처까지
//       사용액 5요소를 산출해, 한도를 부여했을 때 누가 얼마나 막히는지 계산한다.
// 정합성 게이트: 기존 통제대상(한도∪특별여신) 조합은 getCreditList() 결과와 값이 일치해야 한다.
//
// ★ 계산 로직은 slCredit.mjs getCreditList()와 동일. #Cust(대상 모집단)만 확장했다.
import { getPool, sql } from '../db.mjs';
import { getCreditList } from '../slCredit.mjs';
import { writeFileSync } from 'node:fs';

const COMPANY = 1;
const OUT = process.env.IMPACT_OUT || 'credit_impact_a.csv';

function today() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

const StdDate = today();
const pool = await getPool();

// ── provenance ────────────────────────────────────────────────────────────────
const prov = (await pool.request().query(
  "SELECT srv=@@SERVERNAME, db=DB_NAME(), usr=SUSER_SNAME(), now=CONVERT(char(19),GETDATE(),120)",
)).recordset[0];
console.log(`측정: ${prov.srv} / ${prov.db} · ${prov.now} · READ-ONLY (user=${prov.usr})`);
console.log(`StdDate=${StdDate}\n`);

// ── 확장 모집단 산출 ──────────────────────────────────────────────────────────
const t0 = Date.now();
const req = pool.request();
req.input('StdDate', sql.NChar(8), StdDate);
const r = await req.query(`
SET NOCOUNT ON;
DECLARE @CompanySeq INT = ${COMPANY};
DECLARE @AccInitYM NCHAR(6), @AvailMon INT, @FromDate NCHAR(8);
SELECT @AccInitYM = FrSttlYM FROM _TDAAccFiscal WITH(NOLOCK)
 WHERE CompanySeq = @CompanySeq AND FiscalYear = LEFT(@StdDate, 4);
EXEC @AvailMon = dbo._SCOMEnvR @CompanySeq, 8023, 0, 0;
SET @FromDate = CONVERT(NCHAR(8), DATEADD(m, ISNULL(@AvailMon, 0) * -1, @StdDate), 112);
DECLARE @Yr1 NCHAR(8) = CONVERT(NCHAR(8), DATEADD(m, -12, @StdDate), 112);

SELECT AccInitYM=@AccInitYM, AvailMon=@AvailMon, FromDate=@FromDate, Yr1=@Yr1;

-- ★확장 모집단: (최근 12개월 수주) ∪ (회기 미수누계 존재) ∪ (기존 한도·특별여신 등록)
CREATE TABLE #Cust(CustSeq INT, CurrSeq INT, MaxCredit DECIMAL(19,5) DEFAULT 0,
                   IsIncludeNote NCHAR(1) DEFAULT '', SpecCredit DECIMAL(19,5) DEFAULT 0);
INSERT #Cust(CustSeq, CurrSeq)
SELECT CustSeq, CurrSeq FROM (
  SELECT DISTINCT CustSeq, CurrSeq FROM _TSLOrder WITH(NOLOCK)
   WHERE CompanySeq=@CompanySeq AND OrderDate BETWEEN @Yr1 AND @StdDate AND IsStop <> '1'
  UNION
  SELECT DISTINCT CustSeq, CurrSeq FROM _TSLBillCreditSum WITH(NOLOCK)
   WHERE CompanySeq=@CompanySeq AND SumYM BETWEEN @AccInitYM AND LEFT(@StdDate,6)
  UNION
  SELECT DISTINCT CustSeq, CurrSeq FROM _TSLCustCredit WITH(NOLOCK) WHERE CompanySeq=@CompanySeq
  UNION
  SELECT DISTINCT CustSeq, CurrSeq FROM _TSLCustSpecCredit WITH(NOLOCK)
   WHERE CompanySeq=@CompanySeq AND IsCfm='1' AND @StdDate BETWEEN SDate AND EDate
) x;

-- 기존 등록값 반영 (없으면 0/'')
UPDATE c SET c.MaxCredit = ISNULL(cc.MaxCredit,0), c.IsIncludeNote = ISNULL(cc.IsIncludeNote,'')
  FROM #Cust c JOIN _TSLCustCredit cc WITH(NOLOCK)
    ON cc.CompanySeq=@CompanySeq AND cc.CustSeq=c.CustSeq AND cc.CurrSeq=c.CurrSeq;
UPDATE c SET c.SpecCredit = s.Amt
  FROM #Cust c JOIN (
    SELECT CustSeq, CurrSeq, Amt=SUM(ISNULL(SpecCreditAmt,0)) FROM _TSLCustSpecCredit WITH(NOLOCK)
     WHERE CompanySeq=@CompanySeq AND IsCfm='1' AND @StdDate BETWEEN SDate AND EDate
     GROUP BY CustSeq, CurrSeq) s ON s.CustSeq=c.CustSeq AND s.CurrSeq=c.CurrSeq;

SELECT CustCnt=COUNT(*) FROM #Cust;

-- ① 미수누계 (SumType=2 반전)
CREATE TABLE #Ar(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #Ar
SELECT b.CustSeq, b.CurrSeq,
       SUM(CASE WHEN b.SumType = 2 THEN (b.CurAmt + b.CurVat) * -1 ELSE b.CurAmt + b.CurVat END)
  FROM _TSLBillCreditSum b WITH(NOLOCK)
       JOIN #Cust c ON c.CustSeq = b.CustSeq AND c.CurrSeq = b.CurrSeq
 WHERE b.CompanySeq = @CompanySeq AND b.SumYM BETWEEN @AccInitYM AND LEFT(@StdDate, 6)
 GROUP BY b.CustSeq, b.CurrSeq;

-- ③ 어음미도래 — 확장 모집단은 IsIncludeNote 미설정이므로 '참고값'으로 전건 산출
CREATE TABLE #Note(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #Note
SELECT rc.CustSeq, rc.CurrSeq, SUM(ISNULL(rd.CurAmt * rd.SMDrOrCr, 0))
  FROM _TSLReceiptDesc rd WITH(NOLOCK)
       JOIN _TSLReceipt rc WITH(NOLOCK) ON rd.CompanySeq = rc.CompanySeq AND rd.ReceiptSeq = rc.ReceiptSeq
       JOIN #Cust c ON c.CustSeq = rc.CustSeq AND c.CurrSeq = rc.CurrSeq
 WHERE rd.CompanySeq = @CompanySeq AND rd.DueDate > @StdDate
 GROUP BY rc.CustSeq, rc.CurrSeq;

-- ④ 미납수주
CREATE TABLE #TMP_PROGRESSTABLE(IDOrder INT IDENTITY, TABLENAME NVARCHAR(100));
CREATE TABLE #Temp_Progress(IDX_NO INT IDENTITY, ProgSeq INT, ProgSerl INT, ProgSubSerl INT);
CREATE TABLE #TCOMProgressTracking(IDX_NO INT, IDOrder INT, Seq INT, Serl INT, SubSerl INT,
  Qty DECIMAL(19,5), StdQty DECIMAL(19,5), Amt DECIMAL(19,5), VAT DECIMAL(19,5));
CREATE TABLE #SO(IdxNo INT IDENTITY, OrderSeq INT, OrderSerl INT, OrderSubSerl INT,
  CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #SO(OrderSeq, OrderSerl, OrderSubSerl, CustSeq, CurrSeq, Amt)
SELECT b.OrderSeq, b.OrderSerl, b.OrderSubSerl, a.CustSeq, a.CurrSeq, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLOrder a WITH(NOLOCK)
       JOIN _TSLOrderItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.OrderSeq = b.OrderSeq
       JOIN #Cust c ON c.CustSeq = a.CustSeq AND c.CurrSeq = a.CurrSeq
 WHERE a.CompanySeq = @CompanySeq AND a.OrderDate BETWEEN @FromDate AND @StdDate
   AND a.IsStop <> '1' AND b.IsStop <> '1';
SELECT SoRows=COUNT(*) FROM #SO;

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLDVReqItem' UNION ALL SELECT '_TSLInvoiceItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT OrderSeq, OrderSerl, OrderSubSerl FROM #SO ORDER BY IdxNo;
EXEC _SCOMProgressTracking @CompanySeq, '_TSLOrderItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', 'ProgSubSerl';

CREATE TABLE #OrderRemain(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #OrderRemain
SELECT s.CustSeq, s.CurrSeq,
       SUM(s.Amt)
       - ISNULL((SELECT SUM(t.Amt + t.VAT) FROM #TCOMProgressTracking t
                  JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                  JOIN #SO s2 ON s2.OrderSeq = tp.ProgSeq AND s2.OrderSerl = tp.ProgSerl AND s2.OrderSubSerl = tp.ProgSubSerl
                  JOIN _TSLDVReqItem di WITH(NOLOCK) ON di.CompanySeq = @CompanySeq AND t.Seq = di.DVReqSeq AND t.Serl = di.DVReqSerl
                  JOIN _TSLDVReq dh WITH(NOLOCK) ON dh.CompanySeq = @CompanySeq AND t.Seq = dh.DVReqSeq
                 WHERE t.IDOrder = 1 AND (di.IsStop = '1' OR dh.IsStop = '1')
                   AND s2.CustSeq = s.CustSeq AND s2.CurrSeq = s.CurrSeq), 0)
       - ISNULL((SELECT SUM(t.Amt + t.VAT) FROM #TCOMProgressTracking t
                  JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                  JOIN #SO s2 ON s2.OrderSeq = tp.ProgSeq AND s2.OrderSerl = tp.ProgSerl AND s2.OrderSubSerl = tp.ProgSubSerl
                 WHERE t.IDOrder = 2 AND s2.CustSeq = s.CustSeq AND s2.CurrSeq = s.CurrSeq), 0)
  FROM #SO s
 GROUP BY s.CustSeq, s.CurrSeq;

-- ⑤ 미청구 명세서
TRUNCATE TABLE #TMP_PROGRESSTABLE; TRUNCATE TABLE #Temp_Progress; TRUNCATE TABLE #TCOMProgressTracking;
CREATE TABLE #INV(IdxNo INT IDENTITY, InvoiceSeq INT, InvoiceSerl INT, CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #INV(InvoiceSeq, InvoiceSerl, CustSeq, CurrSeq, Amt)
SELECT b.InvoiceSeq, b.InvoiceSerl, a.CustSeq, a.CurrSeq, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLInvoice a WITH(NOLOCK)
       JOIN _TSLInvoiceItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.InvoiceSeq = b.InvoiceSeq
       JOIN #Cust c ON c.CustSeq = a.CustSeq AND c.CurrSeq = a.CurrSeq
 WHERE a.CompanySeq = @CompanySeq AND a.InvoiceDate BETWEEN @FromDate AND @StdDate;
SELECT InvRows=COUNT(*) FROM #INV;

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLSalesItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT InvoiceSeq, InvoiceSerl, 0 FROM #INV ORDER BY IdxNo;
EXEC _SCOMProgressTracking @CompanySeq, '_TSLInvoiceItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', '';

CREATE TABLE #InvRemain(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #InvRemain
SELECT i.CustSeq, i.CurrSeq,
       SUM(i.Amt)
       - ISNULL((SELECT SUM(sb.CurAmt + sb.CurVAT) FROM #TCOMProgressTracking t
                  JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                  JOIN #INV i2 ON i2.InvoiceSeq = tp.ProgSeq AND i2.InvoiceSerl = tp.ProgSerl
                  JOIN _TSLSalesBillRelation sb WITH(NOLOCK) ON sb.CompanySeq = @CompanySeq
                       AND t.Seq = sb.SalesSeq AND t.Serl = sb.SalesSerl
                 WHERE i2.CustSeq = i.CustSeq AND i2.CurrSeq = i.CurrSeq), 0)
  FROM #INV i
 GROUP BY i.CustSeq, i.CurrSeq;

-- 최근 12개월 수주액 (한도 정책 시나리오 기준선)
CREATE TABLE #Yr(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5), Cnt INT);
INSERT #Yr
SELECT a.CustSeq, a.CurrSeq, SUM(ISNULL(b.CurAmt + b.CurVAT,0)), COUNT(DISTINCT a.OrderSeq)
  FROM _TSLOrder a WITH(NOLOCK)
       JOIN _TSLOrderItem b WITH(NOLOCK) ON a.CompanySeq=b.CompanySeq AND a.OrderSeq=b.OrderSeq
       JOIN #Cust c ON c.CustSeq=a.CustSeq AND c.CurrSeq=a.CurrSeq
 WHERE a.CompanySeq=@CompanySeq AND a.OrderDate BETWEEN @Yr1 AND @StdDate
   AND a.IsStop <> '1' AND b.IsStop <> '1'
 GROUP BY a.CustSeq, a.CurrSeq;

-- 최종
SELECT c.CustSeq, c.CurrSeq,
       CustName = ISNULL(cu.CustName, CONVERT(NVARCHAR(20), c.CustSeq)),
       CustNo = ISNULL(cu.CustNo,''), CredLevel = ISNULL(cu.UMCredLevel,0),
       MaxCredit = c.MaxCredit, SpecCredit = c.SpecCredit, IsIncludeNote = c.IsIncludeNote,
       ArSum = ISNULL(ar.Amt, 0), NoteSum = ISNULL(nt.Amt, 0),
       OrderRemain = ISNULL(orr.Amt, 0), InvoiceRemain = ISNULL(ir.Amt, 0),
       Yr1Amt = ISNULL(y.Amt, 0), Yr1Cnt = ISNULL(y.Cnt, 0)
  FROM #Cust c
       LEFT JOIN _TDACust cu WITH(NOLOCK) ON cu.CompanySeq = @CompanySeq AND cu.CustSeq = c.CustSeq
       LEFT JOIN #Ar ar ON ar.CustSeq = c.CustSeq AND ar.CurrSeq = c.CurrSeq
       LEFT JOIN #Note nt ON nt.CustSeq = c.CustSeq AND nt.CurrSeq = c.CurrSeq
       LEFT JOIN #OrderRemain orr ON orr.CustSeq = c.CustSeq AND orr.CurrSeq = c.CurrSeq
       LEFT JOIN #InvRemain ir ON ir.CustSeq = c.CustSeq AND ir.CurrSeq = c.CurrSeq
       LEFT JOIN #Yr y ON y.CustSeq = c.CustSeq AND y.CurrSeq = c.CurrSeq
 ORDER BY c.CustSeq, c.CurrSeq;
`);

const meta = r.recordsets[0][0];
console.log(`회기초=${meta.AccInitYM} · AvailMon=${meta.AvailMon} · ④⑤기간=${meta.FromDate}~${StdDate} · 12개월기준=${meta.Yr1}`);
console.log(`모집단 ${r.recordsets[1][0].CustCnt}조합 · #SO ${r.recordsets[2][0].SoRows}행 · #INV ${r.recordsets[3][0].InvRows}행`);
console.log(`산출 소요 ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);

const rows = r.recordsets[4].map((x) => {
  const maxCredit = Number(x.MaxCredit), specCredit = Number(x.SpecCredit);
  const isIncludeNote = String(x.IsIncludeNote).trim() === '1';
  const arSum = Number(x.ArSum), noteSum = Number(x.NoteSum);
  const orderRemain = Number(x.OrderRemain), invoiceRemain = Number(x.InvoiceRemain);
  // 현행 판정과 동일: ③은 IsIncludeNote='1'일 때만 사용액에 가산
  const used = arSum + (isIncludeNote ? noteSum : 0) + orderRemain + invoiceRemain;
  const limit = maxCredit + specCredit;
  return {
    custSeq: x.CustSeq, currSeq: x.CurrSeq, custName: x.CustName, custNo: x.CustNo,
    credLevel: x.CredLevel, maxCredit, specCredit, isIncludeNote,
    arSum, noteSum, orderRemain, invoiceRemain,
    yr1Amt: Number(x.Yr1Amt), yr1Cnt: Number(x.Yr1Cnt),
    used, limit,
    isExempt: limit === 0,
    isOver: limit > 0 && limit - used < 0,
  };
});

// ── 게이트: 기존 통제대상 조합은 getCreditList()와 값이 일치해야 한다 ─────────────
console.log('[게이트] 기존 통제대상 조합 값 대조 (vs getCreditList)');
const base = await getCreditList(pool, { stdDate: StdDate });
const key = (o) => `${o.custSeq}/${o.currSeq}`;
const mine = new Map(rows.map((o) => [key(o), o]));
let g_ok = 0, g_fail = 0, g_miss = 0;
const gFails = [];
for (const b of base.rows.filter((x) => !x.isExempt)) {
  const m = mine.get(key(b));
  if (!m) { g_miss++; gFails.push(`${key(b)} 모집단 누락`); continue; }
  const d = Math.abs(m.used - b.used);
  if (d < 0.01 && m.limit === b.limit && m.isOver === b.isOver) g_ok++;
  else { g_fail++; gFails.push(`${key(b)} ${b.custName}: used ${b.used} vs ${m.used} (Δ${d.toFixed(2)}), over ${b.isOver} vs ${m.isOver}`); }
}
console.log(`  OK ${g_ok} / FAIL ${g_fail} / 모집단누락 ${g_miss}  → ${g_fail + g_miss === 0 ? 'GATE PASS' : 'GATE FAIL'}`);
gFails.slice(0, 10).forEach((f) => console.log('   - ' + f));
console.log();

// ── 현황 ─────────────────────────────────────────────────────────────────────
const won = (n) => Math.round(n).toLocaleString('ko-KR');
const krw = rows.filter((x) => x.currSeq === 1);
const active = rows.filter((x) => x.yr1Amt > 0);          // 최근 12개월 실거래
const exposed = rows.filter((x) => x.isExempt && x.used > 0); // 통제 면제 + 사용액 존재

console.log('[현황]');
console.log(`  전체 모집단            : ${rows.length}조합`);
console.log(`  현재 통제대상(한도>0)  : ${rows.filter((x) => !x.isExempt).length}조합 · 그중 초과 ${rows.filter((x) => x.isOver).length}`);
console.log(`  통제면제(한도=0)       : ${rows.filter((x) => x.isExempt).length}조합`);
console.log(`   └ 그중 채권 사용액>0  : ${exposed.length}조합 · 합계 ${won(exposed.reduce((s, x) => s + x.used, 0))}`);
console.log(`  최근12개월 수주 거래처  : ${active.length}조합 · 수주액 ${won(active.reduce((s, x) => s + x.yr1Amt, 0))}`);
console.log();

// 사용액 분포 (통제면제 + 최근 12개월 거래 있는 곳)
const target = rows.filter((x) => x.isExempt && x.yr1Amt > 0);
const bands = [
  ['≤0 (채권없음)', (u) => u <= 0],
  ['0 ~ 1천만', (u) => u > 0 && u <= 1e7],
  ['1천만 ~ 5천만', (u) => u > 1e7 && u <= 5e7],
  ['5천만 ~ 1억', (u) => u > 5e7 && u <= 1e8],
  ['1억 ~ 5억', (u) => u > 1e8 && u <= 5e8],
  ['5억 초과', (u) => u > 5e8],
];
console.log(`[통제면제 & 최근12개월 거래 있는 ${target.length}조합 — 현재 채권 사용액 분포]`);
for (const [label, f] of bands) {
  const g = target.filter((x) => f(x.used));
  if (g.length) console.log(`  ${label.padEnd(16)} ${String(g.length).padStart(5)}조합  사용액합 ${won(g.reduce((s, x) => s + x.used, 0)).padStart(18)}`);
}
console.log();

// ── 시나리오 ─────────────────────────────────────────────────────────────────
const scenarios = [
  ['P1 한도=12개월수주액×25%(≈3개월분)', (x) => x.yr1Amt * 0.25],
  ['P2 한도=12개월수주액×50%(≈6개월분)', (x) => x.yr1Amt * 0.50],
  ['P3 한도=12개월수주액×100%', (x) => x.yr1Amt * 1.00],
  ['P4 한도=일괄 1억원', () => 1e8],
  ['P5 한도=일괄 5천만원', () => 5e7],
];
console.log('[시나리오별 영향 — 통제면제 조합에 한도를 신규 부여했다고 가정]');
console.log('  ※ 대상=통제면제 & 최근12개월 수주 있는 조합, 초과=신규수주 저장 차단');
console.log(`  ${'시나리오'.padEnd(34)} ${'차단조합'.padStart(8)} ${'비율'.padStart(7)} ${'해당 12개월 수주액'.padStart(20)} ${'비중'.padStart(7)}`);
const yrTotal = target.reduce((s, x) => s + x.yr1Amt, 0);
for (const [label, fn] of scenarios) {
  const blocked = target.filter((x) => {
    const lim = fn(x);
    return lim > 0 && lim - x.used < 0;
  });
  const amt = blocked.reduce((s, x) => s + x.yr1Amt, 0);
  console.log(`  ${label.padEnd(34)} ${String(blocked.length).padStart(8)} ${((blocked.length / target.length) * 100).toFixed(1).padStart(6)}% ${won(amt).padStart(20)} ${((amt / yrTotal) * 100).toFixed(1).padStart(6)}%`);
}
console.log();

// P2 기준 상위 차단 거래처
const p2 = target
  .filter((x) => x.yr1Amt * 0.5 - x.used < 0)
  .sort((a, b) => b.yr1Amt - a.yr1Amt)
  .slice(0, 15);
console.log('[P2(50%) 기준 차단될 거래처 상위 15 — 12개월 수주액순]');
console.log(`  ${'거래처'.padEnd(28)} ${'통화'.padStart(4)} ${'12개월수주'.padStart(16)} ${'사용액'.padStart(16)} ${'가정한도'.padStart(16)}`);
for (const x of p2) {
  console.log(`  ${String(x.custName).slice(0, 26).padEnd(28)} ${String(x.currSeq).padStart(4)} ${won(x.yr1Amt).padStart(16)} ${won(x.used).padStart(16)} ${won(x.yr1Amt * 0.5).padStart(16)}`);
}
console.log();

// ── CSV ──────────────────────────────────────────────────────────────────────
const head = 'CustSeq,CurrSeq,CustNo,CustName,CredLevel,MaxCredit,SpecCredit,IsIncludeNote,ArSum,NoteSum,OrderRemain,InvoiceRemain,Used,Limit,IsExempt,IsOver,Yr1Amt,Yr1Cnt';
const body = rows.map((x) => [
  x.custSeq, x.currSeq, `"${x.custNo}"`, `"${String(x.custName).replaceAll('"', "'")}"`, x.credLevel,
  x.maxCredit, x.specCredit, x.isIncludeNote ? 1 : 0,
  x.arSum, x.noteSum, x.orderRemain, x.invoiceRemain, x.used, x.limit,
  x.isExempt ? 1 : 0, x.isOver ? 1 : 0, x.yr1Amt, x.yr1Cnt,
].join(','));
writeFileSync(OUT, '﻿' + [head, ...body].join('\r\n'), 'utf8');
console.log(`CSV 저장: ${OUT} (${rows.length}행)`);

await pool.close();
