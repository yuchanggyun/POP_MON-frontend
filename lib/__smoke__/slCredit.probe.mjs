// frontend/lib/__smoke__/slCredit.probe.mjs
// /sl-credit probe — .206 READ-ONLY. 실행: node lib/__smoke__/slCredit.probe.mjs
// 검증 항목: ①스키마 실측 ②진행추적 EXEC 배치 동작 ③체크 SP EXEC 계약 ④환경설정 EXEC
import { getPool, sql } from '../db.mjs';
import { execQuerySp } from '../ksXml.mjs';

const pool = await getPool();

// ① 스키마 실측 — 컬럼명 확정 (OrderNo? DueDate? SMDrOrCr 위치?)
for (const t of ['_TSLOrder', '_TSLOrderItem', '_TSLReceipt', '_TSLReceiptDesc',
                 '_TSLInvoice', '_TSLInvoiceItem', '_TSLCustCredit', '_TSLCustSpecCredit',
                 '_TSLBillCreditSum', '_TSLSalesBillRelation', '_TDACust']) {
  const r = await pool.request().query(
    `SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('${t}') ORDER BY column_id`);
  console.log(`[${t}]`, r.recordset.map((x) => x.name).join(', '));
}

// ② 진행추적 EXEC 배치 — 여신한도 거래처 1곳의 최근 1개월 수주로 스모크
const batch = `
SET NOCOUNT ON;
DECLARE @CompanySeq INT = 1;
DECLARE @StdDate NCHAR(8) = CONVERT(NCHAR(8), GETDATE(), 112);
DECLARE @AvailMon INT; EXEC @AvailMon = dbo._SCOMEnvR @CompanySeq, 8023, 0, 0;
DECLARE @FromDate NCHAR(8) = CONVERT(NCHAR(8), DATEADD(m, ISNULL(@AvailMon,0)*-1, @StdDate), 112);
SELECT AvailMon = @AvailMon, FromDate = @FromDate;

CREATE TABLE #TMP_PROGRESSTABLE(IDOrder INT IDENTITY, TABLENAME NVARCHAR(100));
CREATE TABLE #Temp_Progress(IDX_NO INT IDENTITY, ProgSeq INT, ProgSerl INT, ProgSubSerl INT);
CREATE TABLE #TCOMProgressTracking(IDX_NO INT, IDOrder INT, Seq INT, Serl INT, SubSerl INT,
  Qty DECIMAL(19,5), StdQty DECIMAL(19,5), Amt DECIMAL(19,5), VAT DECIMAL(19,5));

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLDVReqItem' UNION ALL SELECT '_TSLInvoiceItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT TOP 50 B.OrderSeq, B.OrderSerl, B.OrderSubSerl
  FROM _TSLOrder A WITH(NOLOCK)
       JOIN _TSLOrderItem B WITH(NOLOCK) ON A.CompanySeq=B.CompanySeq AND A.OrderSeq=B.OrderSeq
 WHERE A.CompanySeq=@CompanySeq AND A.OrderDate BETWEEN @FromDate AND @StdDate
   AND A.CustSeq IN (SELECT CustSeq FROM _TSLCustCredit WITH(NOLOCK) WHERE CompanySeq=@CompanySeq)
 ORDER BY B.OrderSeq, B.OrderSerl;

EXEC _SCOMProgressTracking @CompanySeq, '_TSLOrderItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', 'ProgSubSerl';
SELECT TrackRows = COUNT(*) FROM #TCOMProgressTracking;
SELECT TOP 5 * FROM #TCOMProgressTracking;`;
const r2 = await pool.request().query(batch);
console.log('[진행추적 배치]', JSON.stringify(r2.recordsets, null, 1).slice(0, 2000));

// ③ 체크 SP EXEC — 여신한도 보유 거래처 1곳으로 (PgmType='O')
const cust = await pool.request().query(`
  SELECT TOP 1 cc.CustSeq, cc.CurrSeq, cc.MaxCredit,
         BizUnit = ISNULL((SELECT TOP 1 BizUnit FROM _TSLOrder o WITH(NOLOCK)
                            WHERE o.CompanySeq=1 AND o.CustSeq=cc.CustSeq ORDER BY o.OrderDate DESC), 1)
    FROM _TSLCustCredit cc WITH(NOLOCK)
   WHERE cc.CompanySeq=1 AND ISNULL(cc.MaxCredit,0) > 0 ORDER BY cc.CustSeq`);
const c = cust.recordset[0];
console.log('[표본 거래처]', c);
const rows = await execQuerySp(pool, '_SSLCustCreditLimitCheck', {
  BizUnit: c.BizUnit, StdDate: '', CustSeq: c.CustSeq, CurrSeq: c.CurrSeq,
  Amt: 0, PgmType: 'O', SourceSeq: 0,
});
console.log('[체크 SP 결과]', rows);

await pool.close();
