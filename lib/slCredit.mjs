// frontend/lib/slCredit.mjs
// 여신 현황(/sl-credit) 도메인 쿼리 — 서버 전용(mssql 의존). READ-ONLY.
// ★ 권위: _SSLCustCreditLimitCheck 소스(스펙 §1) + docs/erp-sl-credit-web/probes/credit_check_contract.md
// 판정식 5요소: ①미수누계 ②저장분(조회=0) ③어음미도래(IsIncludeNote=1만) ④미납수주 ⑤미청구명세서
// ④⑤만 BizUnit 스코프. 진행추적은 _SCOMProgressTracking EXEC 재사용(재현 금지 — 다홉·ADD_DEL).
import { sql } from './db.mjs';
import { execQuerySp } from './ksXml.mjs';

const COMPANY = 1;

/** 공통 프리앰블: 회기시작월·유효기간·환경설정을 세션 변수로 준비 */
const PREAMBLE = `
SET NOCOUNT ON;
DECLARE @CompanySeq INT = ${COMPANY};
DECLARE @AccInitYM NCHAR(6), @AvailMon INT, @FromDate NCHAR(8);
SELECT @AccInitYM = FrSttlYM FROM _TDAAccFiscal WITH(NOLOCK)
 WHERE CompanySeq = @CompanySeq AND FiscalYear = LEFT(@StdDate, 4);
EXEC @AvailMon = dbo._SCOMEnvR @CompanySeq, 8023, 0, 0;
SET @FromDate = CONVERT(NCHAR(8), DATEADD(m, ISNULL(@AvailMon, 0) * -1, @StdDate), 112);
`;

/** 진행추적 temp 3종 생성 (체크 SP와 동일 스키마) */
const TRACK_TABLES = `
CREATE TABLE #TMP_PROGRESSTABLE(IDOrder INT IDENTITY, TABLENAME NVARCHAR(100));
CREATE TABLE #Temp_Progress(IDX_NO INT IDENTITY, ProgSeq INT, ProgSerl INT, ProgSubSerl INT);
CREATE TABLE #TCOMProgressTracking(IDX_NO INT, IDOrder INT, Seq INT, Serl INT, SubSerl INT,
  Qty DECIMAL(19,5), StdQty DECIMAL(19,5), Amt DECIMAL(19,5), VAT DECIMAL(19,5));
`;

// ★버그수정(자기일치 게이트 실패로 발견): #Temp_Progress.IDX_NO는 IDENTITY라 DELETE로는 시드가
// 리셋되지 않는다 — ④ 통과 후 ⑤에서 계속 이어지면 _SCOMProgressTracking이 그대로 echo하는
// #TCOMProgressTracking.IDX_NO가 #INV/#SO의 새 IdxNo(1부터 재시작)와 어긋나 조인이 통째로 밀린다.
// TRUNCATE는 로컬 #temp에서 IDENTITY 시드를 1로 재설정한다(실측 확인) — DML 무결성과 무관, 배치 내부 재사용일 뿐.
const TRACK_RESET = `
TRUNCATE TABLE #TMP_PROGRESSTABLE; TRUNCATE TABLE #Temp_Progress; TRUNCATE TABLE #TCOMProgressTracking;
`;

function normStdDate(stdDate) {
  const t = String(stdDate ?? '').replaceAll('-', '').trim();
  if (!/^\d{8}$/.test(t)) {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }
  return t;
}

/**
 * 목록: 여신한도 등록(또는 유효 특별여신) 거래처 전건의 한도/사용액 5요소/잔여.
 * ④⑤는 전 사업부문 합산(스펙 §5 — 화면값 >= 저장 시 판정값).
 */
export async function getCreditList(pool, { stdDate } = {}) {
  const req = pool.request();
  req.input('StdDate', sql.NChar(8), normStdDate(stdDate));
  const r = await req.query(`
${PREAMBLE}
-- RS0: 환경설정 배너
DECLARE @E8019 INT, @E8020 INT, @E8021 INT, @E8022 INT;
EXEC @E8019 = dbo._SCOMEnvR @CompanySeq, 8019, 0, 0;
EXEC @E8020 = dbo._SCOMEnvR @CompanySeq, 8020, 0, 0;
EXEC @E8021 = dbo._SCOMEnvR @CompanySeq, 8021, 0, 0;
EXEC @E8022 = dbo._SCOMEnvR @CompanySeq, 8022, 0, 0;
SELECT E8019 = @E8019, E8020 = @E8020, E8021 = @E8021, E8022 = @E8022,
       E8023 = @AvailMon, AccInitYM = @AccInitYM, FromDate = @FromDate, StdDate = @StdDate;

-- 대상 거래처 (한도 등록 ∪ 유효 특별여신) — ★리뷰 수정1: 체크 SP는
-- ISNULL(@MaxCredit,0)+ISNULL(@SpecCreditAmt,0)=0 일 때만 skip하므로 한도행이 없어도
-- 유효 특별여신(SUM>0)만으로 통제 대상이다. 진짜 합집합으로 구성.
CREATE TABLE #Cust(CustSeq INT, CurrSeq INT, MaxCredit DECIMAL(19,5), IsIncludeNote NCHAR(1), SpecCredit DECIMAL(19,5));
INSERT #Cust
SELECT cc.CustSeq, cc.CurrSeq, ISNULL(cc.MaxCredit, 0), ISNULL(cc.IsIncludeNote, ''),
       ISNULL((SELECT SUM(ISNULL(sc.SpecCreditAmt, 0)) FROM _TSLCustSpecCredit sc WITH(NOLOCK)
                WHERE sc.CompanySeq = @CompanySeq AND sc.CustSeq = cc.CustSeq AND sc.CurrSeq = cc.CurrSeq
                  AND sc.IsCfm = '1' AND @StdDate BETWEEN sc.SDate AND sc.EDate), 0)
  FROM _TSLCustCredit cc WITH(NOLOCK)
 WHERE cc.CompanySeq = @CompanySeq;

-- 한도행 없이 유효 특별여신만 있는 (CustSeq,CurrSeq) 보강
INSERT #Cust(CustSeq, CurrSeq, MaxCredit, IsIncludeNote, SpecCredit)
SELECT sc.CustSeq, sc.CurrSeq, 0, '', SUM(ISNULL(sc.SpecCreditAmt, 0))
  FROM _TSLCustSpecCredit sc WITH(NOLOCK)
 WHERE sc.CompanySeq = @CompanySeq AND sc.IsCfm = '1' AND @StdDate BETWEEN sc.SDate AND sc.EDate
   AND NOT EXISTS (SELECT 1 FROM #Cust c WHERE c.CustSeq = sc.CustSeq AND c.CurrSeq = sc.CurrSeq)
 GROUP BY sc.CustSeq, sc.CurrSeq;

-- ① 미수누계 (SumType=2 반전)
CREATE TABLE #Ar(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #Ar
SELECT b.CustSeq, b.CurrSeq,
       SUM(CASE WHEN b.SumType = 2 THEN (b.CurAmt + b.CurVat) * -1 ELSE b.CurAmt + b.CurVat END)
  FROM _TSLBillCreditSum b WITH(NOLOCK)
       JOIN #Cust c ON c.CustSeq = b.CustSeq AND c.CurrSeq = b.CurrSeq
 WHERE b.CompanySeq = @CompanySeq AND b.SumYM BETWEEN @AccInitYM AND LEFT(@StdDate, 6)
 GROUP BY b.CustSeq, b.CurrSeq;

-- ③ 어음미도래 (합산은 IsIncludeNote='1'만 — 클라 아님, 여기서 판정)
CREATE TABLE #Note(CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #Note
SELECT rc.CustSeq, rc.CurrSeq, SUM(ISNULL(rd.CurAmt * rd.SMDrOrCr, 0))
  FROM _TSLReceiptDesc rd WITH(NOLOCK)
       JOIN _TSLReceipt rc WITH(NOLOCK) ON rd.CompanySeq = rc.CompanySeq AND rd.ReceiptSeq = rc.ReceiptSeq
       JOIN #Cust c ON c.CustSeq = rc.CustSeq AND c.CurrSeq = rc.CurrSeq AND c.IsIncludeNote = '1'
 WHERE rd.CompanySeq = @CompanySeq AND rd.DueDate > @StdDate
 GROUP BY rc.CustSeq, rc.CurrSeq;

-- ④ 미납수주 (전 사업부문, IsStop 제외) — 체크 SP #SOMiDelv 이식
${TRACK_TABLES}
CREATE TABLE #SO(IdxNo INT IDENTITY, OrderSeq INT, OrderSerl INT, OrderSubSerl INT,
  CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #SO(OrderSeq, OrderSerl, OrderSubSerl, CustSeq, CurrSeq, Amt)
SELECT b.OrderSeq, b.OrderSerl, b.OrderSubSerl, a.CustSeq, a.CurrSeq, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLOrder a WITH(NOLOCK)
       JOIN _TSLOrderItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.OrderSeq = b.OrderSeq
       JOIN #Cust c ON c.CustSeq = a.CustSeq AND c.CurrSeq = a.CurrSeq
 WHERE a.CompanySeq = @CompanySeq AND a.OrderDate BETWEEN @FromDate AND @StdDate
   AND a.IsStop <> '1' AND b.IsStop <> '1';

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLDVReqItem' UNION ALL SELECT '_TSLInvoiceItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT OrderSeq, OrderSerl, OrderSubSerl FROM #SO ORDER BY IdxNo;
EXEC _SCOMProgressTracking @CompanySeq, '_TSLOrderItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', 'ProgSubSerl';

-- ★리뷰 수정2: IDX_NO는 #Temp_Progress로부터 echo되므로, #SO/#INV로의 역매핑은
-- IdxNo 위치일치(삽입순서=IDENTITY부여순서라는 비보장 가정) 대신 #Temp_Progress를 거쳐
-- 원 아이템 키(OrderSeq/OrderSerl/OrderSubSerl 등)로 명시적으로 조인한다.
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

-- ⑤ 미청구 명세서 (전 사업부문) — 체크 SP #INVs 이식
${TRACK_RESET}
CREATE TABLE #INV(IdxNo INT IDENTITY, InvoiceSeq INT, InvoiceSerl INT, CustSeq INT, CurrSeq INT, Amt DECIMAL(19,5));
INSERT #INV(InvoiceSeq, InvoiceSerl, CustSeq, CurrSeq, Amt)
SELECT b.InvoiceSeq, b.InvoiceSerl, a.CustSeq, a.CurrSeq, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLInvoice a WITH(NOLOCK)
       JOIN _TSLInvoiceItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.InvoiceSeq = b.InvoiceSeq
       JOIN #Cust c ON c.CustSeq = a.CustSeq AND c.CurrSeq = a.CurrSeq
 WHERE a.CompanySeq = @CompanySeq AND a.InvoiceDate BETWEEN @FromDate AND @StdDate;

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

-- RS1: 최종 목록
SELECT c.CustSeq, c.CurrSeq,
       CustName = ISNULL(cu.CustName, CONVERT(NVARCHAR(20), c.CustSeq)),
       MaxCredit = c.MaxCredit, SpecCredit = c.SpecCredit, IsIncludeNote = c.IsIncludeNote,
       ArSum = ISNULL(ar.Amt, 0), NoteSum = ISNULL(nt.Amt, 0),
       OrderRemain = ISNULL(orr.Amt, 0), InvoiceRemain = ISNULL(ir.Amt, 0)
  FROM #Cust c
       LEFT JOIN _TDACust cu WITH(NOLOCK) ON cu.CompanySeq = @CompanySeq AND cu.CustSeq = c.CustSeq
       LEFT JOIN #Ar ar ON ar.CustSeq = c.CustSeq AND ar.CurrSeq = c.CurrSeq
       LEFT JOIN #Note nt ON nt.CustSeq = c.CustSeq AND nt.CurrSeq = c.CurrSeq
       LEFT JOIN #OrderRemain orr ON orr.CustSeq = c.CustSeq AND orr.CurrSeq = c.CurrSeq
       LEFT JOIN #InvRemain ir ON ir.CustSeq = c.CustSeq AND ir.CurrSeq = c.CurrSeq
 ORDER BY c.CustSeq, c.CurrSeq;
`);
  const [envRow] = r.recordsets[0];
  const rows = r.recordsets[1].map((x) => {
    const limit = Number(x.MaxCredit) + Number(x.SpecCredit);
    const used = Number(x.ArSum) + Number(x.NoteSum) + Number(x.OrderRemain) + Number(x.InvoiceRemain);
    return {
      custSeq: x.CustSeq, currSeq: x.CurrSeq, custName: x.CustName,
      maxCredit: Number(x.MaxCredit), specCredit: Number(x.SpecCredit),
      isIncludeNote: String(x.IsIncludeNote).trim() === '1',
      arSum: Number(x.ArSum), noteSum: Number(x.NoteSum),
      orderRemain: Number(x.OrderRemain), invoiceRemain: Number(x.InvoiceRemain),
      used, limit, remain: limit - used,
      isOver: limit > 0 && limit - used < 0,
      isExempt: limit === 0, // 한도+특별=0 → 체크 SP가 검사 자체를 건너뜀
    };
  });
  return { settings: envRow, rows };
}

/**
 * 드릴다운: 단일 거래처(custSeq+currSeq)의 5요소 분해 + 건별 목록.
 * bizUnit=0 → ④⑤ 전 사업부문 합산, >0 → 해당 사업부문만(저장 컨텍스트 재현).
 *
 * ★ JSDoc 이 없으면 TS 가 두 번째 인자를 기본값 있는 `bizUnit` 하나로만 추론해
 *   `{ bizUnit?: number }` 이 되고, 호출부(pages/api/sl-credit/detail.ts)가 TS2353 으로 깨진다.
 *   `next dev` 는 전체 타입검사를 하지 않아 드러나지 않지만 `next build` 는 실패한다.
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {{ custSeq?: number, currSeq?: number, bizUnit?: number, stdDate?: string }} [opts]
 */
export async function getCreditDetail(pool, { custSeq, currSeq, bizUnit = 0, stdDate } = {}) {
  const req = pool.request();
  req.input('StdDate', sql.NChar(8), normStdDate(stdDate));
  req.input('CustSeq', sql.Int, Number(custSeq));
  req.input('CurrSeq', sql.Int, Number(currSeq));
  req.input('BizUnit', sql.Int, Number(bizUnit) || 0);
  const r = await req.query(`
${PREAMBLE}
-- RS0: 헤더 (한도·특별·설정)
SELECT MaxCredit = ISNULL(cc.MaxCredit, 0), IsIncludeNote = ISNULL(cc.IsIncludeNote, ''),
       CustName = ISNULL(cu.CustName, CONVERT(NVARCHAR(20), @CustSeq)),
       SpecCredit = ISNULL((SELECT SUM(ISNULL(sc.SpecCreditAmt, 0)) FROM _TSLCustSpecCredit sc WITH(NOLOCK)
                             WHERE sc.CompanySeq = @CompanySeq AND sc.CustSeq = @CustSeq AND sc.CurrSeq = @CurrSeq
                               AND sc.IsCfm = '1' AND @StdDate BETWEEN sc.SDate AND sc.EDate), 0),
       AccInitYM = @AccInitYM, AvailMon = @AvailMon, FromDate = @FromDate, StdDate = @StdDate
  FROM _TSLCustCredit cc WITH(NOLOCK)
       LEFT JOIN _TDACust cu WITH(NOLOCK) ON cu.CompanySeq = cc.CompanySeq AND cu.CustSeq = cc.CustSeq
 WHERE cc.CompanySeq = @CompanySeq AND cc.CustSeq = @CustSeq AND cc.CurrSeq = @CurrSeq;

-- RS1: ① 월별 미수누계
SELECT SumYM,
       Amt = SUM(CASE WHEN SumType = 2 THEN (CurAmt + CurVat) * -1 ELSE CurAmt + CurVat END)
  FROM _TSLBillCreditSum WITH(NOLOCK)
 WHERE CompanySeq = @CompanySeq AND CustSeq = @CustSeq AND CurrSeq = @CurrSeq
   AND SumYM BETWEEN @AccInitYM AND LEFT(@StdDate, 6)
 GROUP BY SumYM ORDER BY SumYM;

-- RS2: ③ 어음미도래 건별
SELECT rc.ReceiptSeq, rd.DueDate, Amt = ISNULL(rd.CurAmt * rd.SMDrOrCr, 0)
  FROM _TSLReceiptDesc rd WITH(NOLOCK)
       JOIN _TSLReceipt rc WITH(NOLOCK) ON rd.CompanySeq = rc.CompanySeq AND rd.ReceiptSeq = rc.ReceiptSeq
 WHERE rd.CompanySeq = @CompanySeq AND rc.CustSeq = @CustSeq AND rc.CurrSeq = @CurrSeq
   AND rd.DueDate > @StdDate
 ORDER BY rd.DueDate;

-- ④ 미납수주 건별
${TRACK_TABLES}
CREATE TABLE #SO(IdxNo INT IDENTITY, OrderSeq INT, OrderSerl INT, OrderSubSerl INT, Amt DECIMAL(19,5));
INSERT #SO(OrderSeq, OrderSerl, OrderSubSerl, Amt)
SELECT b.OrderSeq, b.OrderSerl, b.OrderSubSerl, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLOrder a WITH(NOLOCK)
       JOIN _TSLOrderItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.OrderSeq = b.OrderSeq
 WHERE a.CompanySeq = @CompanySeq AND a.CustSeq = @CustSeq AND a.CurrSeq = @CurrSeq
   AND (@BizUnit = 0 OR a.BizUnit = @BizUnit)
   AND a.OrderDate BETWEEN @FromDate AND @StdDate
   AND a.IsStop <> '1' AND b.IsStop <> '1';

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLDVReqItem' UNION ALL SELECT '_TSLInvoiceItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT OrderSeq, OrderSerl, OrderSubSerl FROM #SO ORDER BY IdxNo;
EXEC _SCOMProgressTracking @CompanySeq, '_TSLOrderItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', 'ProgSubSerl';

-- RS3: 수주 헤더별 잔액 (수주금액 − 중단DVReq − 명세서진행분)
SELECT a.OrderSeq, a.OrderDate, a.BizUnit,
       OrderAmt = SUM(s.Amt),
       StopDvAmt = ISNULL((SELECT SUM(t.Amt + t.VAT) FROM #TCOMProgressTracking t
                            JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                            JOIN #SO s2 ON s2.OrderSeq = tp.ProgSeq AND s2.OrderSerl = tp.ProgSerl AND s2.OrderSubSerl = tp.ProgSubSerl
                            JOIN _TSLDVReqItem di WITH(NOLOCK) ON di.CompanySeq = @CompanySeq AND t.Seq = di.DVReqSeq AND t.Serl = di.DVReqSerl
                            JOIN _TSLDVReq dh WITH(NOLOCK) ON dh.CompanySeq = @CompanySeq AND t.Seq = dh.DVReqSeq
                           WHERE t.IDOrder = 1 AND (di.IsStop = '1' OR dh.IsStop = '1')
                             AND s2.OrderSeq = a.OrderSeq), 0),
       InvoicedAmt = ISNULL((SELECT SUM(t.Amt + t.VAT) FROM #TCOMProgressTracking t
                              JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                              JOIN #SO s2 ON s2.OrderSeq = tp.ProgSeq AND s2.OrderSerl = tp.ProgSerl AND s2.OrderSubSerl = tp.ProgSubSerl
                             WHERE t.IDOrder = 2 AND s2.OrderSeq = a.OrderSeq), 0)
  FROM #SO s
       JOIN _TSLOrder a WITH(NOLOCK) ON a.CompanySeq = @CompanySeq AND a.OrderSeq = s.OrderSeq
 GROUP BY a.OrderSeq, a.OrderDate, a.BizUnit
 ORDER BY a.OrderDate, a.OrderSeq;

-- ⑤ 미청구 명세서 건별
${TRACK_RESET}
CREATE TABLE #INV(IdxNo INT IDENTITY, InvoiceSeq INT, InvoiceSerl INT, Amt DECIMAL(19,5));
INSERT #INV(InvoiceSeq, InvoiceSerl, Amt)
SELECT b.InvoiceSeq, b.InvoiceSerl, ISNULL(b.CurAmt + b.CurVAT, 0)
  FROM _TSLInvoice a WITH(NOLOCK)
       JOIN _TSLInvoiceItem b WITH(NOLOCK) ON a.CompanySeq = b.CompanySeq AND a.InvoiceSeq = b.InvoiceSeq
 WHERE a.CompanySeq = @CompanySeq AND a.CustSeq = @CustSeq AND a.CurrSeq = @CurrSeq
   AND (@BizUnit = 0 OR a.BizUnit = @BizUnit)
   AND a.InvoiceDate BETWEEN @FromDate AND @StdDate;

INSERT #TMP_PROGRESSTABLE(TABLENAME) SELECT '_TSLSalesItem';
INSERT #Temp_Progress(ProgSeq, ProgSerl, ProgSubSerl)
SELECT InvoiceSeq, InvoiceSerl, 0 FROM #INV ORDER BY IdxNo;
EXEC _SCOMProgressTracking @CompanySeq, '_TSLInvoiceItem', '#Temp_Progress', 'ProgSeq', 'ProgSerl', '';

-- RS4: 명세서 헤더별 잔액 (발생액 − 계산서 발행분)
SELECT a.InvoiceSeq, a.InvoiceDate, a.BizUnit,
       InvAmt = SUM(i.Amt),
       BilledAmt = ISNULL((SELECT SUM(sb.CurAmt + sb.CurVAT) FROM #TCOMProgressTracking t
                            JOIN #Temp_Progress tp ON tp.IDX_NO = t.IDX_NO
                            JOIN #INV i2 ON i2.InvoiceSeq = tp.ProgSeq AND i2.InvoiceSerl = tp.ProgSerl
                            JOIN _TSLSalesBillRelation sb WITH(NOLOCK) ON sb.CompanySeq = @CompanySeq
                                 AND t.Seq = sb.SalesSeq AND t.Serl = sb.SalesSerl
                           WHERE i2.InvoiceSeq = a.InvoiceSeq), 0)
  FROM #INV i
       JOIN _TSLInvoice a WITH(NOLOCK) ON a.CompanySeq = @CompanySeq AND a.InvoiceSeq = i.InvoiceSeq
 GROUP BY a.InvoiceSeq, a.InvoiceDate, a.BizUnit
 ORDER BY a.InvoiceDate, a.InvoiceSeq;

-- RS5: 특별여신 목록
SELECT sc.SpecCreditAmt, sc.SDate, sc.EDate, sc.IsCfm
  FROM _TSLCustSpecCredit sc WITH(NOLOCK)
 WHERE sc.CompanySeq = @CompanySeq AND sc.CustSeq = @CustSeq AND sc.CurrSeq = @CurrSeq
 ORDER BY sc.SDate;
`);
  const [header] = r.recordsets[0];
  return {
    header: header ?? null,
    arMonthly: r.recordsets[1],
    notes: r.recordsets[2],
    orders: r.recordsets[3].map((o) => ({ ...o, Remain: Number(o.OrderAmt) - Number(o.StopDvAmt) - Number(o.InvoicedAmt) })),
    invoices: r.recordsets[4].map((v) => ({ ...v, Remain: Number(v.InvAmt) - Number(v.BilledAmt) })),
    specCredits: r.recordsets[5],
  };
}

/**
 * 시뮬레이션: 체크 SP 자체를 EXEC (재현 아님 — 판정 100% 일치 보장).
 * PgmType='O'(수주), SourceSeq=0(신규). ★ProcType은 정책값 — 해석은 slCreditCodes.interpretSimulation.
 */
export async function simulateOrder(pool, { custSeq, currSeq, bizUnit, amt, stdDate } = {}) {
  const rows = await execQuerySp(pool, '_SSLCustCreditLimitCheck', {
    BizUnit: Number(bizUnit),
    StdDate: normStdDate(stdDate),
    CustSeq: Number(custSeq),
    CurrSeq: Number(currSeq),
    Amt: Number(amt) || 0,
    PgmType: 'O',
    SourceSeq: 0,
  });
  const first = rows?.[0] ?? {};
  return {
    isOverCredit: String(first.IsOverCredit ?? '0').trim() === '1',
    procType: Number(first.ProcType) || null,
    rows,
  };
}
