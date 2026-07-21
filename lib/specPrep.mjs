// frontend/lib/specPrep.mjs
// BOMHub 투입준비 트래커 조회 — 서버 전용. READ-ONLY (DML 없음).
// 호기 신원은 검증된 기존 SP(EVDM_SPDSpecOrderInfoQuery_WEB) 재사용, 준비상태 집계만 직접 SQL.
// 실측 근거: docs/superpowers/specs/2026-07-15-bomhub-prep-tracker-design.md §2.1
import { sql } from './db.mjs';
import { queryOrderInfo } from './bomHub.mjs';

/**
 * 호기별 준비상태 집계.
 * ⚠️ WithItem/PuPending 은 "ItemNo 채워짐"이 아니라 **_TDAItem 실존(IsRealItem)** 기준이다 — spec §2.5.
 *    ItemNo 는 자유텍스트 필드로 쓰인다('-' 전역 33,514건, '설계중', '하부: 25.09.24 ← 25.09.05.').
 *    T1=정확 일치, T2=리비전 접미어(끝 1자) 절삭 일치. 콜레이션이 CI라 대소문자 처리 불필요.
 *    LEN(t)>1 가드: '-' 같은 1자/빈 값에서 LEFT(t, LEN(t)-1)가 음수 길이로 호출되지 않게 한다.
 *    ⚠️ AND 단락평가로 가드하면 실패한다(실측) — SQL Server는 AND 조건의 평가 순서를 보장하지
 *    않아 LEN(t)>1 이 거짓이어도 LEFT()가 먼저 계산되어 537 오류가 난다. CASE WHEN 으로 감싸
 *    LEFT() 자체가 조건부로만 평가되게 한다(라이브 검증 완료).
 * ⚠️ _TDAUMinor 조인 없음(집계만) → fan-out 위험 없음. _TDAItem 은 (CompanySeq,ItemNo) 키 유일 — 실측 확인.
 * LastChanged: queryOrderInfo(기존 SP)는 LastDateTime을 반환하지 않으므로 여기서 MAX로 얻는다.
 * ⚠️ PuPending 은 여기서 **전체 호기**(출하 포함) 기준으로 집계한다 — 미조치 탭(PENDING_SOURCE)은
 *    미출하 한정이라 실측 합계가 다르다(1,707 vs 1,176, 격차 531행). 기본 미출하만 필터가 있는
 *    설계 의도이지만, 두 수치가 다른 이유를 다음 독자가 바로 알 수 있도록 남겨둔다.
 */
const SQL_UNIT_AGG = `
SELECT I.OrderInfoSeq,
       SD.SpecDRows AS GroupRows,
       SUM(CASE WHEN T1.ItemSeq IS NOT NULL OR T2.ItemSeq IS NOT NULL THEN 1 ELSE 0 END) AS WithItem,
       SUM(CASE WHEN (T1.ItemSeq IS NOT NULL OR T2.ItemSeq IS NOT NULL)
                 AND (I.PuCheck IS NULL OR LTRIM(RTRIM(I.PuCheck)) <> '1') THEN 1 ELSE 0 END) AS PuPending,
       MAX(I.LastDateTime) AS LastChanged
  FROM Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
  CROSS APPLY (SELECT t = LTRIM(RTRIM(ISNULL(I.ItemNo, '')))) X
  LEFT JOIN _TDAItem T1 WITH (NOLOCK)
    ON T1.CompanySeq = I.CompanySeq AND X.t <> '' AND T1.ItemNo = X.t
  LEFT JOIN _TDAItem T2 WITH (NOLOCK)
    ON T2.CompanySeq = I.CompanySeq AND T2.ItemNo = CASE WHEN LEN(X.t) > 1 THEN LEFT(X.t, LEN(X.t) - 1) END
  -- 분모는 상세화면(SQL_UNIT_DETAIL)과 동일하게 Evdm_TPDSpecD 건수로 고정한다(spec §7: "n/506").
  -- 사양 1건당 상수이므로 호기별 상관 서브쿼리가 아니라 스칼라 1회 계산으로 CROSS JOIN 한다.
  CROSS JOIN (SELECT COUNT(*) AS SpecDRows FROM Evdm_TPDSpecD
               WHERE CompanySeq = @CompanySeq AND BizUnit = @BizUnit AND SpecSeq = @SpecSeq) SD
 WHERE I.CompanySeq = @CompanySeq AND I.BizUnit = @BizUnit AND I.SpecSeq = @SpecSeq
 GROUP BY I.OrderInfoSeq, SD.SpecDRows`;

/**
 * ① 호기 목록 + 준비상태 집계.
 * @param {object} pool
 * @param {{companySeq:number, bizUnit:number, specSeq:number, openOnly:boolean}} p
 * @returns {Promise<Array<object>>} 호기 1행 + {GroupRows, WithItem, PuPending, ItemRate}
 */
export async function queryPrepUnits(pool, p) {
  // 호기 신원 — 기존 검증 SP (inOutCheckYN=false → 출하완료 포함, openOnly는 여기서 거른다)
  const units = await queryOrderInfo(pool, {
    bizUnit: p.bizUnit, specSeq: p.specSeq, inOutCheckYN: false,
  });

  const r = await pool.request()
    .input('CompanySeq', sql.Int, p.companySeq)
    .input('BizUnit', sql.Int, p.bizUnit)
    .input('SpecSeq', sql.Int, p.specSeq)
    .query(SQL_UNIT_AGG);

  const agg = new Map();
  let specDRows = 0; // GroupRows 는 사양 1건당 상수(Evdm_TPDSpecD 건수) — 결과행 중 아무거나에서 뽑아도 동일
  for (const row of r.recordset) {
    specDRows = Number(row.GroupRows) || specDRows;
    agg.set(Number(row.OrderInfoSeq), {
      groupRows: Number(row.GroupRows) || 0,
      withItem: Number(row.WithItem) || 0,
      puPending: Number(row.PuPending) || 0,
      lastChanged: row.LastChanged || null,
    });
  }

  // 집계 쿼리에 행이 없는 호기(Evdm_TPDSpecOrderInfoItem 미보유)도 상세화면과 같은 분모를 쓴다.
  const EMPTY = { groupRows: specDRows, withItem: 0, puPending: 0, lastChanged: null };
  const merged = units.map((u) => {
    const a = agg.get(Number(u.OrderInfoSeq)) || EMPTY;
    return {
      ...u,
      GroupRows: a.groupRows,
      WithItem: a.withItem,
      PuPending: a.puPending,
      LastChanged: a.lastChanged,
      ItemRate: a.groupRows === 0 ? 0 : a.withItem / a.groupRows,
      IsOpen: String(u.DvDate || '').trim() === '',
    };
  });

  return p.openOnly ? merged.filter((u) => u.IsOpen) : merged;
}

/**
 * ② 호기 1대의 관리그룹 격자.
 * SpecD(관리그룹 정의)를 기준으로 LEFT JOIN — 사양품번 미제공 행도 나온다.
 * ⚠️ _TDAUMinor 는 (CompanySeq, MinorSeq) 복합키. 단독 조인 시 6× fan-out.
 */
const SQL_UNIT_DETAIL = `
SELECT D.SpecSerl, D.SpecGroupSerl, D.ControlNo, D.ManageCode,
       D.SpecDetailName, D.SpecDetailNameK, D.OnlyDesign,
       G.MinorName AS GroupKindName,
       C.MinorName AS ManageCodeName,
       I.ItemNo, I.PuCheck, I.DesignCheck, I.ProdCheck, I.ReleaseYn,
       I.DesignComment, I.Remark, I.LastDateTime,
       CASE WHEN T1.ItemSeq IS NOT NULL OR T2.ItemSeq IS NOT NULL THEN 1 ELSE 0 END AS IsRealItem,
       PI.PrepStatus, PI.PendingReason, PI.ReplyNote, PI.OwnerUserSeq, PI.DueDate
  FROM Evdm_TPDSpecD D WITH (NOLOCK)
  LEFT JOIN Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
    ON I.CompanySeq = D.CompanySeq AND I.BizUnit = D.BizUnit AND I.SpecSeq = D.SpecSeq
   AND I.SpecSerl = D.SpecSerl AND I.OrderInfoSeq = @OrderInfoSeq
  CROSS APPLY (SELECT t = LTRIM(RTRIM(ISNULL(I.ItemNo, '')))) X
  LEFT JOIN _TDAItem T1 WITH (NOLOCK)
    ON T1.CompanySeq = D.CompanySeq AND X.t <> '' AND T1.ItemNo = X.t
  LEFT JOIN _TDAItem T2 WITH (NOLOCK)
    ON T2.CompanySeq = D.CompanySeq AND T2.ItemNo = CASE WHEN LEN(X.t) > 1 THEN LEFT(X.t, LEN(X.t) - 1) END
  LEFT JOIN _TDAUMinor G WITH (NOLOCK)
    ON G.CompanySeq = D.CompanySeq AND G.MinorSeq = D.SpecGroupSerl
  LEFT JOIN _TDAUMinor C WITH (NOLOCK)
    ON C.CompanySeq = D.CompanySeq AND C.MinorSeq = D.ManageCode
  LEFT JOIN EVDM_TPDSpecPrepItem PI WITH (NOLOCK)
    ON PI.CompanySeq = D.CompanySeq AND PI.OrderInfoSeq = @OrderInfoSeq AND PI.SpecSerl = D.SpecSerl
 WHERE D.CompanySeq = @CompanySeq AND D.BizUnit = @BizUnit AND D.SpecSeq = @SpecSeq
 ORDER BY D.SpecGroupSerl, D.ControlNo, D.SpecSerl`;

export async function queryPrepUnitDetail(pool, p) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, p.companySeq)
    .input('BizUnit', sql.Int, p.bizUnit)
    .input('SpecSeq', sql.Int, p.specSeq)
    .input('OrderInfoSeq', sql.Int, p.orderInfoSeq)
    .query(SQL_UNIT_DETAIL);
  return r.recordset;
}

/**
 * ③ 미조치 전용의 FROM/WHERE — 건수 쿼리와 페이지 쿼리가 **같은 조건을 공유**하도록 상수로 분리.
 * ⚠️ 미조치 = **IsRealItem=1** AND PuCheck<>'1' (spec §2.5). "ItemNo 채워짐"이 아니다.
 * ⚠️ 고아 Item 1,671건 실측 → INNER JOIN 으로 배제.
 */
const PENDING_SOURCE = `
    FROM Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
    INNER JOIN Evdm_TPDSpecOrderInfo O WITH (NOLOCK)
      ON O.CompanySeq = I.CompanySeq AND O.OrderInfoSeq = I.OrderInfoSeq
    CROSS APPLY (SELECT t = LTRIM(RTRIM(ISNULL(I.ItemNo, '')))) X
    LEFT JOIN _TDAItem T1 WITH (NOLOCK)
      ON T1.CompanySeq = I.CompanySeq AND X.t <> '' AND T1.ItemNo = X.t
    LEFT JOIN _TDAItem T2 WITH (NOLOCK)
      ON T2.CompanySeq = I.CompanySeq AND T2.ItemNo = CASE WHEN LEN(X.t) > 1 THEN LEFT(X.t, LEN(X.t) - 1) END
    LEFT JOIN Evdm_TPDSpecD D WITH (NOLOCK)
      ON D.CompanySeq = I.CompanySeq AND D.BizUnit = I.BizUnit
     AND D.SpecSeq = I.SpecSeq AND D.SpecSerl = I.SpecSerl
    LEFT JOIN _TDAUMinor G WITH (NOLOCK)
      ON G.CompanySeq = D.CompanySeq AND G.MinorSeq = D.SpecGroupSerl
    LEFT JOIN _TDAUMinor C WITH (NOLOCK)
      ON C.CompanySeq = D.CompanySeq AND C.MinorSeq = D.ManageCode
   WHERE I.CompanySeq = @CompanySeq AND I.BizUnit = @BizUnit AND I.SpecSeq = @SpecSeq
     AND LTRIM(RTRIM(ISNULL(O.DvDate, ''))) = ''
     AND (T1.ItemSeq IS NOT NULL OR T2.ItemSeq IS NOT NULL)
     AND (I.PuCheck IS NULL OR LTRIM(RTRIM(I.PuCheck)) <> '1')`;

/**
 * 2문 배치: [0]=전체 건수, [1]=요청 페이지.
 * ⚠️ 건수를 페이지 행에서 읽지 않는다 — 범위 밖 페이지에서 행이 0개면 total이 거짓말을 하기 때문.
 * ⚠️ OFFSET/FETCH 금지(EVDM 호환성 100 = SQL2008) → ROW_NUMBER() 사용.
 */
const SQL_PENDING = `
SELECT COUNT(*) AS TotalCnt ${PENDING_SOURCE};

WITH P AS (
  SELECT I.OrderInfoSeq, O.SerialNo, O.SalesArea, O.ModelSeq,
         D.ControlNo, D.SpecDetailNameK, D.SpecGroupSerl,
         G.MinorName AS GroupKindName,
         C.MinorName AS ManageCodeName,
         I.ItemNo, I.LastDateTime,
         1 AS IsRealItem,
         -- SerialNo 는 호기간 유일하지 않다(중복 15건 실측) — I.OrderInfoSeq, D.SpecSerl 을 덧붙여
         -- 전순서(total order)로 만든다. 그렇지 않으면 COUNT/페이지 두 실행 사이에 SQL Server가
         -- 동률 행을 다르게 정렬할 수 있어 페이지 경계에서 행이 중복되거나 누락될 수 있다.
         ROW_NUMBER() OVER (ORDER BY O.SerialNo, D.SpecGroupSerl, D.ControlNo, I.OrderInfoSeq, D.SpecSerl) AS rn
  ${PENDING_SOURCE}
)
SELECT * FROM P WHERE rn > @Skip AND rn <= @Take ORDER BY rn`;

export async function queryPrepPending(pool, p) {
  const page = Math.max(1, Number(p.page) || 1);
  const pageSize = Math.min(500, Math.max(1, Number(p.pageSize) || 100));
  const skip = (page - 1) * pageSize;
  const r = await pool.request()
    .input('CompanySeq', sql.Int, p.companySeq)
    .input('BizUnit', sql.Int, p.bizUnit)
    .input('SpecSeq', sql.Int, p.specSeq)
    .input('Skip', sql.Int, skip)
    .input('Take', sql.Int, skip + pageSize)
    .query(SQL_PENDING);
  const total = Number(r.recordsets[0]?.[0]?.TotalCnt) || 0;
  const rows = r.recordsets[1] || [];
  return { rows, total, page, pageSize };
}

/** 관리그룹 1행의 입력 이력 (시간역순) — ← 조립·타임라인용 */
const SQL_ITEM_LOG = `
SELECT FieldName, OldValue, NewValue, UserSeq, ChangeDateTime
  FROM EVDM_TPDSpecPrepLog WITH (NOLOCK)
 WHERE CompanySeq=@CompanySeq AND OrderInfoSeq=@OrderInfoSeq AND SpecSerl=@SpecSerl
 ORDER BY ChangeDateTime DESC, LogSeq DESC`;

export async function queryPrepItemLog(pool, p) {
  const r = await pool.request()
    .input('CompanySeq', sql.Int, p.companySeq)
    .input('OrderInfoSeq', sql.Int, p.orderInfoSeq)
    .input('SpecSerl', sql.Int, p.specSerl)
    .query(SQL_ITEM_LOG);
  return r.recordset;
}
