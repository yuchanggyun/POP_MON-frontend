/**
 * 부품판매 반자동화 서브1 — 서버 조회 (원시 SQL, READ-ONLY).
 *
 * 실측 근거: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §4·§5
 * ⚠ 이 모듈은 SELECT/EXEC(읽기전용 SP)만 한다. DML 금지.
 */
import { sql } from './db.mjs';
import { judgeBadge } from './slPartsAutoCodes.mjs';

/**
 * 현 회계연도 시작월(YYYYMM).
 * `_TLGWHStock.PrevQty`는 회계연도 시작월에만 채워지므로 창고재고 집계 범위의 하한이 된다.
 * 하드코딩 금지 — 회기가 바뀌면 100배 오차가 난다(스펙 §5).
 *
 * ⚠ 브리프 초안 SQL(`_TCOMEnv` ⋈ `_TDAAccFiscal` ON `F.FiscalSeq = CONVERT(INT,E.EnvValue)`,
 *   `F.StartDate`)은 실측 결과 기각 — sys.columns 확인 결과 `_TDAAccFiscal`에
 *   `FiscalSeq`/`StartDate` 컬럼 자체가 없다(실제: `FiscalSerl`, `FrSttlYM`, `ToSttlYM`).
 *   게다가 이 DB의 `_TDAAccFiscal`은 CompanySeq=1 기준 FiscalYear=2023(FrSttlYM=202301~
 *   ToSttlYM=202312)에서 갱신이 멈춰 있어, "현재"(2026) 회계연도에 대응하는 행 자체가 없다
 *   (브리프가 가정한 단순 조인으로는 어떤 컬럼명을 쓰든 NULL이 나온다).
 *
 *   ERP가 실제로 회계기간을 산정하는 로직은 `_SLGGetInOutStock`(스펙 §5가 등가로 인용한 SP)이
 *   내부에서 호출하는 `_SACGetAccTerm`이다. 그 SP는:
 *     1) `_TDAAccFiscal`에 정확히 매치되는 행이 있으면 그 FrSttlYM/ToSttlYM을 그대로 반환하고,
 *     2) 없으면(현재 이 DB의 상태) `_TCACompany.SttlMonth`(결산월) ⋈ `_TDASMinor`
 *        (MajorSeq=1014)로 회계연도를 동적 산출한다(12월 결산법인이면 YYYY+'01'~YYYY+'12').
 *   이 분기 로직을 JS/SQL로 재구현하는 대신 기존 SP를 그대로 EXEC한다 — ERP 실제 판정과
 *   100% 일치를 보장하고, 재구현에 따른 추측/불일치 위험을 없앤다. `_SACGetAccTerm`은
 *   내부에 INSERT/UPDATE/DELETE가 없는 순수 조회·계산 SP(SELECT + OUTPUT 파라미터 할당만).
 *
 *   실측(EXEC _SACGetAccTerm @CompanySeq=1, @CurrDate=NULL):
 *     FrYM='202601', ToYM='202612' (CompanySeq=1의 `_TCACompany.SttlMonth`=12 → 달력연도 회기).
 *   → 스펙 §5가 명시한 "현 회기 202601~202612 실측"과 일치.
 */
export async function getFiscalStartYM(pool) {
  const req = pool.request();
  req.input('CompanySeq', sql.Int, 1);
  // NULL → SP 내부에서 GETDATE() 사용(DB 서버 시각 기준, 클라이언트 시계 불일치 회피)
  req.input('CurrDate', sql.NChar(8), null);
  req.output('FrYM', sql.NChar(6));
  req.output('ToYM', sql.NChar(6));

  const result = await req.execute('_SACGetAccTerm');
  const raw = result.output?.FrYM;
  const ym = raw ? String(raw).trim() : '';

  if (!/^\d{6}$/.test(ym)) {
    throw new Error(
      `회계연도 시작월을 구하지 못했습니다 (_SACGetAccTerm 결과: ${JSON.stringify(result.output)})`
    );
  }
  return ym;
}

/**
 * 승인완료 부품 국내수주의 미출고 잔량.
 *
 * 산식(스펙 §4): remain = STDQty - (직결18 + 2홉18)
 *   직결18 = SUM(ToSTDQty * ADD_DEL) WHERE From=19 AND To=18
 *   2홉18  = LNK(19→16, HAVING SUM(ADD_DEL)>0) ⋈ SUM(ToSTDQty*ADD_DEL) WHERE From=16 AND To=18
 *
 * ★ _TComSourceDaily는 부호형 append-only 이력이다. 모든 SUM에 * ADD_DEL 가중 필수.
 *   ⚠ 이 모듈은 최종 `WHERE ... > 0` 필터가 선행하므로 누락되어도 음수로 드러나지 않는다
 *   (2026-07-16 최종 리뷰 정정 — 스펙 §4의 "음수로 드러난다" 서술은 필터 없는 연구 시점
 *   서술이라 배포 코드에는 성립하지 않는다). 실제 증상은 **행수가 조용히 준다**:
 *   취소분 189,578행이 가중 없이 합산되면 574행이 음수로 떨어져 `>0` 필터가 통째로 삼키고
 *   화면은 299→213행이 된다(같은 날 실측). 회귀 감시는 `countNegativeRemain`(아래) +
 *   스모크의 red-green 가드가 담당한다(수정 2) — 이게 이 산식의 유일한 안전망이다.
 * ★ OrderSeq 셋(OS)을 D18/L16에 JOIN으로 푸시다운해야 한다. 없으면 4.0s → 있으면 1.6s.
 *
 * 실측 참고치(2026-07-16 측정 기준, 12개월): 299라인 / 109건 / 잔량합 1083 / 음수 0
 * — 실시간 ERP 데이터라 매일 달라지는 게 정상이다. "기대값"이 아니라 참고 스냅샷일 뿐,
 * 정확한 최신 값은 스모크(`slPartsAuto.smoke.mjs`) 실행 시점 출력을 신뢰할 것.
 */
export async function queryBacklog(pool, { months = 12 } = {}) {
  const r = await pool.request()
    .input('months', sql.Int, months)
    .query(`
      WITH Ord AS (
        SELECT O.OrderSeq, OI.OrderSerl, O.OrderNo, O.OrderDate,
               C.CustName, OI.ItemSeq, I.ItemNo, I.ItemName,
               OI.WHSeq, W.WHName, ISNULL(A.IsQty, '0') AS IsQty, OI.STDQty
          FROM _TSLOrder O WITH (NOLOCK)
          JOIN _TSLOrderItem OI WITH (NOLOCK)
            ON OI.CompanySeq = O.CompanySeq AND OI.OrderSeq = O.OrderSeq
          JOIN _TSLOrder_Confirm CF WITH (NOLOCK)
            ON CF.CompanySeq = O.CompanySeq AND CF.CfmSeq = O.OrderSeq
           AND CF.CfmSerl = 0 AND CF.CfmSubSerl = 0 AND CF.CfmCode = 1
          LEFT JOIN _TDACust C WITH (NOLOCK)
            ON C.CompanySeq = O.CompanySeq AND C.CustSeq = O.CustSeq
          LEFT JOIN _TDAItem I WITH (NOLOCK)
            ON I.CompanySeq = O.CompanySeq AND I.ItemSeq = OI.ItemSeq
          LEFT JOIN _TDAItemAsset A WITH (NOLOCK)
            ON A.CompanySeq = I.CompanySeq AND A.AssetSeq = I.AssetSeq
          LEFT JOIN _TDAWH W WITH (NOLOCK)
            ON W.CompanySeq = O.CompanySeq AND W.WHSeq = OI.WHSeq
         WHERE O.CompanySeq = 1
           AND O.UMOrderKind = 8022003   -- 부품
           AND O.SMExpKind   = 8009001   -- 내수
           AND O.OrderDate >= CONVERT(NCHAR(8), DATEADD(MONTH, -@months, GETDATE()), 112)
           AND O.OrderDate <= CONVERT(NCHAR(8), GETDATE(), 112)
      ),
      OS AS (SELECT DISTINCT OrderSeq FROM Ord),      -- ★ 푸시다운 키
      D18 AS (   -- 직결 19 -> 18
        SELECT S.FromSeq, S.FromSerl, SUM(S.ToSTDQty * S.ADD_DEL) AS Qty
          FROM _TComSourceDaily S WITH (NOLOCK)
          JOIN OS ON OS.OrderSeq = S.FromSeq
         WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 18
         GROUP BY S.FromSeq, S.FromSerl
      ),
      L16 AS (   -- 19 -> 16 유효 링크만
        SELECT S.FromSeq, S.FromSerl, S.ToSeq, S.ToSerl, S.ToSubSerl
          FROM _TComSourceDaily S WITH (NOLOCK)
          JOIN OS ON OS.OrderSeq = S.FromSeq
         WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 16
         GROUP BY S.FromSeq, S.FromSerl, S.ToSeq, S.ToSerl, S.ToSubSerl
        HAVING SUM(S.ADD_DEL) > 0
      ),
      H18 AS (   -- 2홉 19 -> 16 -> 18
        SELECT L.FromSeq, L.FromSerl, SUM(S.ToSTDQty * S.ADD_DEL) AS Qty
          FROM L16 L
          JOIN _TComSourceDaily S WITH (NOLOCK)
            ON S.CompanySeq = 1 AND S.FromTableSeq = 16 AND S.ToTableSeq = 18
           AND S.FromSeq = L.ToSeq AND S.FromSerl = L.ToSerl
           AND S.FromSubSerl = L.ToSubSerl
         GROUP BY L.FromSeq, L.FromSerl
      ),
      DV16 AS (   -- ★ 출하의뢰(19->16) 보유 여부 — 수주 단위(FromSerl 무관) SUM(ADD_DEL)>0
                  -- 우리 프로세스는 출하의뢰를 만들지 않으므로(수주→명세서 직결), 이미 보유한
                  -- 수주에 From=19 직결 명세서를 만들면 기존 출하의뢰가 미소비로 매달린다.
                  -- 사용자 확정(2026-07-22): 입구에서 배지로 표시(선택불가), 하드 제외 아님.
        SELECT S.FromSeq AS OrderSeq, SUM(S.ADD_DEL) AS SumAddDel
          FROM _TComSourceDaily S WITH (NOLOCK)
          JOIN OS ON OS.OrderSeq = S.FromSeq
         WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 16
         GROUP BY S.FromSeq
        HAVING SUM(S.ADD_DEL) > 0
      )
      SELECT Ord.*,
             (Ord.STDQty - (ISNULL(D18.Qty, 0) + ISNULL(H18.Qty, 0))) AS RemainQty,
             CASE WHEN DV16.OrderSeq IS NOT NULL THEN 1 ELSE 0 END AS HasDeliveryReq
        FROM Ord
        LEFT JOIN D18 ON D18.FromSeq = Ord.OrderSeq AND D18.FromSerl = Ord.OrderSerl
        LEFT JOIN H18 ON H18.FromSeq = Ord.OrderSeq AND H18.FromSerl = Ord.OrderSerl
        LEFT JOIN DV16 ON DV16.OrderSeq = Ord.OrderSeq
       WHERE (Ord.STDQty - (ISNULL(D18.Qty, 0) + ISNULL(H18.Qty, 0))) > 0
       ORDER BY Ord.OrderDate DESC, Ord.OrderSeq, Ord.OrderSerl
    `);

  return r.recordset.map((x) => ({
    orderSeq: x.OrderSeq, orderSerl: x.OrderSerl,
    orderNo: x.OrderNo, orderDate: x.OrderDate,
    custName: x.CustName, itemSeq: x.ItemSeq,
    itemNo: x.ItemNo, itemName: x.ItemName,
    whSeq: x.WHSeq, whName: x.WHName,
    isQty: x.IsQty, stdQty: Number(x.STDQty),
    remainQty: Number(x.RemainQty),
    hasDeliveryReq: x.HasDeliveryReq === 1,
  }));
}

/**
 * 진단 전용(수정 2, 2026-07-16 최종 리뷰) — ADD_DEL 가중 회귀 감시.
 *
 * `queryBacklog`의 산식(Ord/OS/D18/L16/H18 CTE)은 정확하지만 최종 `WHERE ... > 0` 필터가
 * 음수 잔량을 JS 도달 전에 걸러낸다. 그래서 스모크가 `backlog.filter(r => r.remainQty < 0)`
 * 만 보면 항상 0건이라 ADD_DEL 가중이 통째로 빠져도 가드가 영원히 발화하지 않는다
 * (실측: 가중 O → 음수 0 / 가중 X → 음수 574, 노출행 299→213로 조용히 준다).
 *
 * 이 함수는 `queryBacklog`와 동일한 CTE를 쓰되 최종 `> 0` 필터를 빼고 음수 건수만 센다 —
 * 산식 자체는 절대 건드리지 않는다(제품 코드와 동일 텍스트, COUNT 대상만 다르다).
 */
export async function countNegativeRemain(pool, { months = 12 } = {}) {
  const r = await pool.request()
    .input('months', sql.Int, months)
    .query(`
      WITH Ord AS (
        SELECT O.OrderSeq, OI.OrderSerl, O.OrderNo, O.OrderDate,
               C.CustName, OI.ItemSeq, I.ItemNo, I.ItemName,
               OI.WHSeq, W.WHName, ISNULL(A.IsQty, '0') AS IsQty, OI.STDQty
          FROM _TSLOrder O WITH (NOLOCK)
          JOIN _TSLOrderItem OI WITH (NOLOCK)
            ON OI.CompanySeq = O.CompanySeq AND OI.OrderSeq = O.OrderSeq
          JOIN _TSLOrder_Confirm CF WITH (NOLOCK)
            ON CF.CompanySeq = O.CompanySeq AND CF.CfmSeq = O.OrderSeq
           AND CF.CfmSerl = 0 AND CF.CfmSubSerl = 0 AND CF.CfmCode = 1
          LEFT JOIN _TDACust C WITH (NOLOCK)
            ON C.CompanySeq = O.CompanySeq AND C.CustSeq = O.CustSeq
          LEFT JOIN _TDAItem I WITH (NOLOCK)
            ON I.CompanySeq = O.CompanySeq AND I.ItemSeq = OI.ItemSeq
          LEFT JOIN _TDAItemAsset A WITH (NOLOCK)
            ON A.CompanySeq = I.CompanySeq AND A.AssetSeq = I.AssetSeq
          LEFT JOIN _TDAWH W WITH (NOLOCK)
            ON W.CompanySeq = O.CompanySeq AND W.WHSeq = OI.WHSeq
         WHERE O.CompanySeq = 1
           AND O.UMOrderKind = 8022003   -- 부품
           AND O.SMExpKind   = 8009001   -- 내수
           AND O.OrderDate >= CONVERT(NCHAR(8), DATEADD(MONTH, -@months, GETDATE()), 112)
           AND O.OrderDate <= CONVERT(NCHAR(8), GETDATE(), 112)
      ),
      OS AS (SELECT DISTINCT OrderSeq FROM Ord),
      D18 AS (   -- 직결 19 -> 18
        SELECT S.FromSeq, S.FromSerl, SUM(S.ToSTDQty * S.ADD_DEL) AS Qty
          FROM _TComSourceDaily S WITH (NOLOCK)
          JOIN OS ON OS.OrderSeq = S.FromSeq
         WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 18
         GROUP BY S.FromSeq, S.FromSerl
      ),
      L16 AS (   -- 19 -> 16 유효 링크만
        SELECT S.FromSeq, S.FromSerl, S.ToSeq, S.ToSerl, S.ToSubSerl
          FROM _TComSourceDaily S WITH (NOLOCK)
          JOIN OS ON OS.OrderSeq = S.FromSeq
         WHERE S.CompanySeq = 1 AND S.FromTableSeq = 19 AND S.ToTableSeq = 16
         GROUP BY S.FromSeq, S.FromSerl, S.ToSeq, S.ToSerl, S.ToSubSerl
        HAVING SUM(S.ADD_DEL) > 0
      ),
      H18 AS (   -- 2홉 19 -> 16 -> 18
        SELECT L.FromSeq, L.FromSerl, SUM(S.ToSTDQty * S.ADD_DEL) AS Qty
          FROM L16 L
          JOIN _TComSourceDaily S WITH (NOLOCK)
            ON S.CompanySeq = 1 AND S.FromTableSeq = 16 AND S.ToTableSeq = 18
           AND S.FromSeq = L.ToSeq AND S.FromSerl = L.ToSerl
           AND S.FromSubSerl = L.ToSubSerl
         GROUP BY L.FromSeq, L.FromSerl
      )
      SELECT COUNT(*) AS NegCount
        FROM Ord
        LEFT JOIN D18 ON D18.FromSeq = Ord.OrderSeq AND D18.FromSerl = Ord.OrderSerl
        LEFT JOIN H18 ON H18.FromSeq = Ord.OrderSeq AND H18.FromSerl = Ord.OrderSerl
       WHERE (Ord.STDQty - (ISNULL(D18.Qty, 0) + ISNULL(H18.Qty, 0))) < 0
    `);

  return Number(r.recordset[0].NegCount);
}

/**
 * 가용재고 = 창고재고 + PO(+1) + TransIn(+1) - TransOut(-1) - Order(-1, 자기 제외)
 *
 * 실측 근거: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §5·§8.
 * ERP 정본 = `_SLGAvailStockItemDlgQuery`가 `_TLGAvailStockENV`(IsNotUsed=0)에 등록된 8종을
 * 동적 EXEC — 실측(백로그 기준 후보 행수): PO 20 / TransIn·TransOut 12 / Order 48 /
 * 나머지 4종(ProdPlan/EtcIn/CommitOut/EtcOut) 0 → 4종만 구현하면 등가(§5).
 *
 * ★ 창고재고는 회계연도 범위로 한정한다(§5).
 *   PrevQty가 회계연도 시작월에만 채워지므로 전체합산 시 기초가 중복 가산된다
 *   (718쌍 중 529 불일치, 최대 100배).
 * ★ 진행차감(_SCOMProgressTracking) 미반영 — §8 결정 그대로 따름: PO/Order 후보가
 *   20/48행으로 미미해 판정 영향 없다고 설계 단계에서 이미 확정됨(엄밀 등가는 미검증이나
 *   범위 내로 수용). TransIn/TransOut만 예외 — 별도 실측으로 Prog 차감 포함(아래 참조).
 * ★ 자기 차감 제외: `_SLGAvailStockOrder`에 판정 대상 수주 자신이 포함된다.
 *   현재 AddCalcDays=0(모든 4종 공통, `_TLGAvailStockENV` 실측)이라 "오늘 이후 전표만" 후보가
 *   되므로 자기차감이 실제로 영향을 주는 라인은 0건(2026-07-15 §5 대조 실측 / 2026-07-16 복합키
 *   교정 시 재확인 — 교정 전후 배지 분포 동일)이나,
 *   설정이 바뀌면 즉시 발현하므로 로직은 항상 넣는다. 제외 키 = (OrderSeq, OrderSerl) 복합키
 *   (스펙 §5). OrderSeq만으로 제외하면 같은 수주의 형제 라인(판정 대상이 아닌 라인)이
 *   동일 (WHSeq, ItemSeq)를 쓸 때 그 정당한 경쟁 수요까지 차감에서 빠져 가용재고가
 *   과대계상된다(2026-07-16 최종 리뷰 지적, 수정 1).
 *
 * ★★ 브리프 원안 SQL 수정 사항 (실측 근거: sys.columns + sp_helptext '_SLGAvailStockPO'/
 *    '_SLGAvailStockOrder', 2026-07-16) — "추측 금지" 원칙에 따라 원본 SP 소스로 확정했다:
 *
 *   1) PO — `_TPUORDPOItem`에 `STDQty`/`STDInQty`/`WHSeq` 컬럼이 **없다**.
 *      실제: `Qty`(발주단위수량) / `StdUnitQty`(재고단위수량, `_SLGAvailStockPO`가 그대로 쓰는
 *      바로 그 컬럼) / `WhSeq`. 입고차감 컬럼 자체가 없다(§8에 따라 진행차감 미반영이므로 불필요).
 *   2) PO 필터 — 브리프는 `PI.DVDate >= @today`(존재하지 않는 컬럼)를 썼으나, 원본 SP는
 *      헤더 `_TPUORDPO.PODate BETWEEN @FromDate AND '99991231'`로 필터한다(품목 납기일이 아님).
 *      `_TLGAvailStockENV`에서 AvailSeq=55(PO) 실측: AddCalcDays=0 → `@FromDate=@today`.
 *      → `P.PODate >= @today`로 교체.
 *   3) Order 필터 — 브리프는 `O.DVDate >= @today`를 썼으나, 원본 `_SLGAvailStockOrder`는
 *      `_TSLOrder.OrderDate BETWEEN @FromDate AND '99991231'`로 필터한다(`B.DVDate >= @STDDate`
 *      줄은 SP 안에 **주석 처리되어 비활성**). AvailSeq=87(Order) 실측: AddCalcDays=0 동일.
 *      → `O.OrderDate >= @today`로 교체. (`_TSLOrder`/`_TSLOrderItem` 자체엔 DVDate가 실재하나,
 *      원본 SP가 그 컬럼으로 필터링하지 않으므로 그대로 따르지 않는다.)
 *   4) TransIn/TransOut — 사용자 실측 SQL을 그대로 채택(`_TLGInOutReq`/`_TLGInOutReqItem`/
 *      `_TLGInOutReqItem_Prog`, `InOutReqType IN (80,81,82,83)`, `ReqDate >= @today`).
 *      운영 실측: TransIn 5행(WH330 도착) / TransOut 5행(WH3 출발) = 단일 이동요청 5품목.
 */
async function queryAvailStock(pool, fiscalStartYM, excludeLines) {
  // ★ SQL 인젝션 가드: excludeLines는 내부 생성 {orderSeq, orderSerl} 정수쌍 배열이어야 한다.
  //   문자열 보간 전에 정수 여부를 코드로 강제한다(값 자체는 그대로 신뢰하지 않는다).
  //   복합키(수정 1) — 두 필드 모두 정수여야 통과.
  const safeLines = excludeLines.filter(
    (r) => Number.isInteger(r.orderSeq) && Number.isInteger(r.orderSerl)
  );
  if (safeLines.length !== excludeLines.length) {
    throw new Error('queryAvailStock: excludeLines에 비정수 값이 포함됨');
  }
  const excludeValuesSql = safeLines.length
    ? safeLines.map((r) => `(${r.orderSeq},${r.orderSerl})`).join(',')
    : '(0,0)';   // 빈 배열 방어 — VALUES는 최소 1행 필요, 존재할 수 없는 키라 실질적 no-op

  const r = await pool.request()
    .input('fromYM', sql.NChar(6), fiscalStartYM)
    .query(`
      DECLARE @today NCHAR(8) = CONVERT(NCHAR(8), GETDATE(), 112);
      DECLARE @toYM  NCHAR(6) = CONVERT(NCHAR(6), GETDATE(), 112);

      WITH ExcludeLines(OrderSeq, OrderSerl) AS (
        SELECT * FROM (VALUES ${excludeValuesSql}) AS V(OrderSeq, OrderSerl)
      ),
      Stk AS (
        SELECT WHSeq, ItemSeq, SUM(STDPrevQty + STDInQty - STDOutQty) AS Qty
          FROM _TLGWHStock WITH (NOLOCK)
         WHERE CompanySeq = 1
           AND StkYM BETWEEN @fromYM AND @toYM   -- 회계연도 하한 + 미래일자 오염 상한
         GROUP BY WHSeq, ItemSeq
      ),
      PO AS (   -- 구매발주 미입고 (+1). 실측(sp_helptext): StdUnitQty·PODate — DVDate 아님
        SELECT PI.WhSeq AS WHSeq, PI.ItemSeq, SUM(ISNULL(PI.StdUnitQty, 0)) AS Qty
          FROM _TPUORDPO P WITH (NOLOCK)
          JOIN _TPUORDPOItem PI WITH (NOLOCK)
            ON PI.CompanySeq = P.CompanySeq AND PI.POSeq = P.POSeq
         WHERE P.CompanySeq = 1
           AND P.PODate >= @today
           AND PI.WhSeq <> 0
           AND ISNULL(PI.IsStop, '') <> '1'
         GROUP BY PI.WhSeq, PI.ItemSeq
      ),
      TransIn AS (   -- (+1) 창고이동 도착
        SELECT A.InWHSeq AS WHSeq, B.ItemSeq,
               SUM(ISNULL(B.STDQty,0) - ISNULL(P.PSTDQty,0)) AS Qty
          FROM _TLGInOutReq A WITH (NOLOCK)
          JOIN _TLGInOutReqItem B WITH (NOLOCK)
            ON A.CompanySeq = B.CompanySeq AND A.ReqSeq = B.ReqSeq
          OUTER APPLY (
               SELECT SUM(ISNULL(PP.ToSTDQty,0)) AS PSTDQty
                 FROM _TLGInOutReqItem_Prog PP WITH (NOLOCK)
                WHERE PP.CompanySeq = A.CompanySeq AND PP.FromSeq = B.ReqSeq AND PP.FromSerl = B.ReqSerl
          ) P
         WHERE A.CompanySeq = 1
           AND A.InOutReqType IN (80,81,82,83)
           AND A.ReqDate >= @today
           AND A.InWHSeq <> 0
           AND A.IsStop <> '1' AND B.IsStop <> '1'
        GROUP BY A.InWHSeq, B.ItemSeq
        HAVING SUM(ISNULL(B.STDQty,0) - ISNULL(P.PSTDQty,0)) > 0
      ),
      TransOut AS ( -- (-1) 창고이동 출발
        SELECT A.OutWHSeq AS WHSeq, B.ItemSeq,
               SUM(ISNULL(B.STDQty,0) - ISNULL(P.PSTDQty,0)) AS Qty
          FROM _TLGInOutReq A WITH (NOLOCK)
          JOIN _TLGInOutReqItem B WITH (NOLOCK)
            ON A.CompanySeq = B.CompanySeq AND A.ReqSeq = B.ReqSeq
          OUTER APPLY (
               SELECT SUM(ISNULL(PP.ToSTDQty,0)) AS PSTDQty
                 FROM _TLGInOutReqItem_Prog PP WITH (NOLOCK)
                WHERE PP.CompanySeq = A.CompanySeq AND PP.FromSeq = B.ReqSeq AND PP.FromSerl = B.ReqSerl
          ) P
         WHERE A.CompanySeq = 1
           AND A.InOutReqType IN (80,81,82,83)
           AND A.ReqDate >= @today
           AND A.OutWHSeq <> 0
           AND A.IsStop <> '1' AND B.IsStop <> '1'
        GROUP BY A.OutWHSeq, B.ItemSeq
        HAVING SUM(ISNULL(B.STDQty,0) - ISNULL(P.PSTDQty,0)) > 0
      ),
      Ordr AS (  -- 수주 미출고 할당 (-1), 자기 제외. 실측(sp_helptext): OrderDate — DVDate 아님
        SELECT OI.WHSeq, OI.ItemSeq, SUM(ISNULL(OI.STDQty, 0)) AS Qty
          FROM _TSLOrder O WITH (NOLOCK)
          JOIN _TSLOrderItem OI WITH (NOLOCK)
            ON OI.CompanySeq = O.CompanySeq AND OI.OrderSeq = O.OrderSeq
         WHERE O.CompanySeq = 1
           AND O.OrderDate >= @today
           AND OI.WHSeq <> 0
           AND ISNULL(O.IsStop, '') <> '1'
           AND ISNULL(OI.IsStop, '') <> '1'
           AND NOT EXISTS (   -- ★ 자기 차감 제외 — (OrderSeq, OrderSerl) 복합키(수정 1)
                 SELECT 1 FROM ExcludeLines X
                  WHERE X.OrderSeq = O.OrderSeq AND X.OrderSerl = OI.OrderSerl
               )
         GROUP BY OI.WHSeq, OI.ItemSeq
      )
      SELECT WHSeq, ItemSeq, SUM(Qty) AS AvailQty
        FROM (
          SELECT WHSeq, ItemSeq, Qty FROM Stk
          UNION ALL SELECT WHSeq, ItemSeq, Qty FROM PO
          UNION ALL SELECT WHSeq, ItemSeq, Qty FROM TransIn
          UNION ALL SELECT WHSeq, ItemSeq, -Qty FROM TransOut
          UNION ALL SELECT WHSeq, ItemSeq, -Qty FROM Ordr
        ) U
       GROUP BY WHSeq, ItemSeq
    `);

  const map = new Map();
  for (const x of r.recordset) {
    map.set(`${x.WHSeq}|${x.ItemSeq}`, Number(x.AvailQty));
  }
  return map;
}

/** 화면이 소비하는 최종 목록: 백로그 + 가용재고 + 배지 판정 */
export async function queryTargets(pool, { months = 12 } = {}) {
  const fiscalStartYM = await getFiscalStartYM(pool);
  const backlog = await queryBacklog(pool, { months });
  if (backlog.length === 0) return [];

  // ★ 복합키(수정 1) — OrderSeq 단독 제외는 형제 라인의 정당한 경쟁 수요까지 없애 가용재고를
  //   과대계상한다(스펙 §5). 백로그는 (orderSeq, orderSerl) 단위로 이미 유일하다.
  const excludeLines = backlog.map((r) => ({ orderSeq: r.orderSeq, orderSerl: r.orderSerl }));
  const availMap = await queryAvailStock(pool, fiscalStartYM, excludeLines);

  return backlog.map((row) => {
    const availQty = availMap.get(`${row.whSeq}|${row.itemSeq}`) ?? 0;
    const j = judgeBadge({
      remainQty: row.remainQty, availQty,
      whSeq: row.whSeq, isQty: row.isQty,
    });
    return { ...row, availQty, badge: j.badge, selectable: j.selectable, badgeLabel: j.label };
  });
}
