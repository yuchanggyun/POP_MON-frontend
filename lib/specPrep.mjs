// frontend/lib/specPrep.mjs
// BOMHub 투입준비 트래커 조회 — 서버 전용. READ-ONLY (DML 없음).
// 호기 신원은 검증된 기존 SP(EVDM_SPDSpecOrderInfoQuery_WEB) 재사용, 준비상태 집계만 직접 SQL.
// 실측 근거: docs/superpowers/specs/2026-07-15-bomhub-prep-tracker-design.md §2.1
import { sql } from './db.mjs';
import { queryOrderInfo } from './bomHub.mjs';

/**
 * 호기별 준비상태 집계.
 * ⚠️ _TDAUMinor 조인 없음(집계만) → fan-out 위험 없음.
 * LastChanged: queryOrderInfo(기존 SP)는 LastDateTime을 반환하지 않으므로 여기서 MAX로 얻는다.
 */
const SQL_UNIT_AGG = `
SELECT I.OrderInfoSeq,
       COUNT(*) AS GroupRows,
       SUM(CASE WHEN I.ItemNo IS NOT NULL AND LTRIM(RTRIM(I.ItemNo)) <> '' THEN 1 ELSE 0 END) AS WithItem,
       SUM(CASE WHEN I.ItemNo IS NOT NULL AND LTRIM(RTRIM(I.ItemNo)) <> ''
                 AND (I.PuCheck IS NULL OR LTRIM(RTRIM(I.PuCheck)) <> '1') THEN 1 ELSE 0 END) AS PuPending,
       MAX(I.LastDateTime) AS LastChanged
  FROM Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
 WHERE I.CompanySeq = @CompanySeq AND I.BizUnit = @BizUnit AND I.SpecSeq = @SpecSeq
 GROUP BY I.OrderInfoSeq`;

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
  for (const row of r.recordset) {
    agg.set(Number(row.OrderInfoSeq), {
      groupRows: Number(row.GroupRows) || 0,
      withItem: Number(row.WithItem) || 0,
      puPending: Number(row.PuPending) || 0,
      lastChanged: row.LastChanged || null,
    });
  }

  const EMPTY = { groupRows: 0, withItem: 0, puPending: 0, lastChanged: null };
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
       I.DesignComment, I.Remark, I.LastDateTime
  FROM Evdm_TPDSpecD D WITH (NOLOCK)
  LEFT JOIN Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
    ON I.CompanySeq = D.CompanySeq AND I.BizUnit = D.BizUnit AND I.SpecSeq = D.SpecSeq
   AND I.SpecSerl = D.SpecSerl AND I.OrderInfoSeq = @OrderInfoSeq
  LEFT JOIN _TDAUMinor G WITH (NOLOCK)
    ON G.CompanySeq = D.CompanySeq AND G.MinorSeq = D.SpecGroupSerl
  LEFT JOIN _TDAUMinor C WITH (NOLOCK)
    ON C.CompanySeq = D.CompanySeq AND C.MinorSeq = D.ManageCode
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
 * ③ 미조치 전용 — 미출하 호기 한정, 사양품번 있고 구매 미체크.
 * ⚠️ OFFSET/FETCH 금지(EVDM 호환성 100 = SQL2008) → ROW_NUMBER() 사용.
 * ⚠️ 고아 Item 1,671건 실측 → INNER JOIN 으로 배제.
 */
const SQL_PENDING = `
WITH P AS (
  SELECT I.OrderInfoSeq, O.SerialNo, O.SalesArea, O.ModelSeq,
         D.ControlNo, D.SpecDetailNameK, D.SpecGroupSerl,
         G.MinorName AS GroupKindName,
         C.MinorName AS ManageCodeName,
         I.ItemNo, I.LastDateTime,
         ROW_NUMBER() OVER (ORDER BY O.SerialNo, D.SpecGroupSerl, D.ControlNo) AS rn,
         COUNT(*) OVER () AS TotalCnt
    FROM Evdm_TPDSpecOrderInfoItem I WITH (NOLOCK)
    INNER JOIN Evdm_TPDSpecOrderInfo O WITH (NOLOCK)
      ON O.CompanySeq = I.CompanySeq AND O.OrderInfoSeq = I.OrderInfoSeq
    LEFT JOIN Evdm_TPDSpecD D WITH (NOLOCK)
      ON D.CompanySeq = I.CompanySeq AND D.BizUnit = I.BizUnit
     AND D.SpecSeq = I.SpecSeq AND D.SpecSerl = I.SpecSerl
    LEFT JOIN _TDAUMinor G WITH (NOLOCK)
      ON G.CompanySeq = D.CompanySeq AND G.MinorSeq = D.SpecGroupSerl
    LEFT JOIN _TDAUMinor C WITH (NOLOCK)
      ON C.CompanySeq = D.CompanySeq AND C.MinorSeq = D.ManageCode
   WHERE I.CompanySeq = @CompanySeq AND I.BizUnit = @BizUnit AND I.SpecSeq = @SpecSeq
     AND LTRIM(RTRIM(ISNULL(O.DvDate, ''))) = ''
     AND I.ItemNo IS NOT NULL AND LTRIM(RTRIM(I.ItemNo)) <> ''
     AND (I.PuCheck IS NULL OR LTRIM(RTRIM(I.PuCheck)) <> '1')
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
  const rows = r.recordset;
  return { rows, total: rows.length > 0 ? Number(rows[0].TotalCnt) : 0, page, pageSize };
}
