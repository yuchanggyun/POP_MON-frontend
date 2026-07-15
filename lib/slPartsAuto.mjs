/**
 * 부품판매 반자동화 서브1 — 서버 조회 (원시 SQL, READ-ONLY).
 *
 * 실측 근거: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §4·§5
 * ⚠ 이 모듈은 SELECT/EXEC(읽기전용 SP)만 한다. DML 금지.
 */
import { sql } from './db.mjs';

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
 *   누락 시 취소분 189,578행이 합산되며 음수 잔량으로만 드러난다.
 * ★ OrderSeq 셋(OS)을 D18/L16에 JOIN으로 푸시다운해야 한다. 없으면 4.0s → 있으면 1.6s.
 *
 * 실측 기대값(12개월): 269라인 / 96건 / 잔량합 821 / 음수 0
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
      )
      SELECT Ord.*,
             (Ord.STDQty - (ISNULL(D18.Qty, 0) + ISNULL(H18.Qty, 0))) AS RemainQty
        FROM Ord
        LEFT JOIN D18 ON D18.FromSeq = Ord.OrderSeq AND D18.FromSerl = Ord.OrderSerl
        LEFT JOIN H18 ON H18.FromSeq = Ord.OrderSeq AND H18.FromSerl = Ord.OrderSerl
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
  }));
}
