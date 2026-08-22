// WMS 조회·품목검색 — EVDM_TWMS* 신규 테이블 + ERP `_TDAItem`/`_TDAWHItem`(SELECT만).
// 패턴: wmsTransWrite.mjs(pool.request() 직접 바인딩). 게이트 무관(조회는 항상 허용).
import { sql } from './db.mjs';

const COMPANY_SEQ = 1;
const WH_SEQ_782 = 782; // 시드 로케이션 원본 = 782 창고 _TDAWHItem.Location

/**
 * LIKE 패턴 특수문자(\ % _ [) 이스케이프. K-System 품번은 '_' 를 다수 포함해
 * (예: AB_01) 이스케이프 없이 LIKE 하면 와일드카드로 오작동한다.
 * 순수 함수 — DB 무관.
 * @param {string} s
 * @returns {string}
 */
export function escapeLike(s) {
  return String(s ?? '').replace(/[\\%_[]/g, '\\$&');
}

function clamp(n, def, min, max) {
  const v = Number(n);
  if (!Number.isFinite(v)) return def;
  return Math.min(Math.max(Math.trunc(v), min), max);
}

/**
 * 품목 검색 — ItemNo 접두 매칭 + ItemName 부분 매칭.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{q: string, top?: number}} params
 */
export async function searchItems(pool, { q, top = 20 } = {}) {
  const req = pool.request();
  req.input('CompanySeq', sql.Int, COMPANY_SEQ);
  req.input('q', sql.NVarChar(100), escapeLike(q ?? ''));
  req.input('Top', sql.Int, clamp(top, 20, 1, 100));
  const rs = await req.query(`
    SELECT TOP (@Top) ItemSeq, ItemNo, ItemName, Spec
      FROM _TDAItem
     WHERE CompanySeq=@CompanySeq
       AND (ItemNo LIKE @q+'%' ESCAPE '\\' OR ItemName LIKE '%'+@q+'%' ESCAPE '\\')
     ORDER BY ItemNo`);
  return rs.recordset;
}

/**
 * 품목의 위치 후보 — ① WMS 실측(Stock×확정 Location) ② 시드(_TDAWHItem.Location, WHSeq=782).
 * WMS 항목을 먼저, 시드 항목을 뒤에 병합해 반환한다.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{itemSeq: number}} params
 */
export async function findItemLocations(pool, { itemSeq } = {}) {
  const itemSeqNum = Number(itemSeq);
  if (!Number.isInteger(itemSeqNum) || itemSeqNum <= 0) {
    throw new Error('itemSeq 필수');
  }

  const wmsReq = pool.request();
  wmsReq.input('ItemSeq', sql.Int, itemSeqNum);
  const wmsRs = await wmsReq.query(`
    SELECT s.LocationSeq, l.LocationCode, s.Qty, s.LotNo
      FROM EVDM_TWMSStock s
      JOIN EVDM_TWMSLocation l ON l.LocationSeq = s.LocationSeq
     WHERE s.ItemSeq=@ItemSeq AND s.Qty<>0 AND l.Status=1
     ORDER BY l.LocationCode`);
  const wmsRows = wmsRs.recordset.map((r) => ({
    source: 'WMS',
    locationSeq: r.LocationSeq,
    locationCode: r.LocationCode,
    qty: r.Qty,
    lotNo: r.LotNo,
  }));

  const seedReq = pool.request();
  seedReq.input('CompanySeq', sql.Int, COMPANY_SEQ);
  seedReq.input('WHSeq', sql.Int, WH_SEQ_782);
  seedReq.input('ItemSeq', sql.Int, itemSeqNum);
  const seedRs = await seedReq.query(`
    SELECT LTRIM(RTRIM(Location)) AS Location
      FROM _TDAWHItem
     WHERE CompanySeq=@CompanySeq AND WHSeq=@WHSeq AND ItemSeq=@ItemSeq
       AND LTRIM(RTRIM(Location))<>''`);
  const seedRows = seedRs.recordset.map((r) => ({
    source: 'SEED',
    legacyLocation: r.Location,
  }));

  return [...wmsRows, ...seedRows];
}

/**
 * 재고 조회 — Stock×Location×_TDAItem, Qty<>0.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{locationSeq?: number, itemSeq?: number, zone?: string}} params
 */
export async function queryStock(pool, { locationSeq, itemSeq, zone } = {}) {
  const req = pool.request();
  req.input('LocationSeq', sql.Int, locationSeq == null ? null : Number(locationSeq));
  req.input('ItemSeq', sql.Int, itemSeq == null ? null : Number(itemSeq));
  req.input('Zone', sql.NVarChar(10), zone == null ? null : String(zone));
  req.input('CompanySeq', sql.Int, COMPANY_SEQ);
  const rs = await req.query(`
    SELECT s.LocationSeq, l.LocationCode, l.Zone, s.ItemSeq, i.ItemNo, i.ItemName, s.LotNo, s.Qty, s.LastDateTime
      FROM EVDM_TWMSStock s
      JOIN EVDM_TWMSLocation l ON l.LocationSeq = s.LocationSeq
      LEFT JOIN _TDAItem i ON i.CompanySeq=@CompanySeq AND i.ItemSeq = s.ItemSeq
     WHERE s.Qty<>0
       AND (@LocationSeq IS NULL OR s.LocationSeq=@LocationSeq)
       AND (@ItemSeq IS NULL OR s.ItemSeq=@ItemSeq)
       AND (@Zone IS NULL OR l.Zone=@Zone)
     ORDER BY l.LocationCode`);
  return rs.recordset;
}

/**
 * 수불 이력 조회 — 최근순(TransSeq DESC). 정정 참조(RefTransSeq)·사유(Reason) 포함.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{locationSeq?: number, itemSeq?: number, entryUser?: number, top?: number}} params
 */
export async function queryTrans(pool, { locationSeq, itemSeq, entryUser, top = 100 } = {}) {
  const req = pool.request();
  req.input('LocationSeq', sql.Int, locationSeq == null ? null : Number(locationSeq));
  req.input('ItemSeq', sql.Int, itemSeq == null ? null : Number(itemSeq));
  req.input('EntryUser', sql.Int, entryUser == null ? null : Number(entryUser));
  req.input('Top', sql.Int, clamp(top, 100, 1, 500));
  const rs = await req.query(`
    SELECT TOP (@Top) TransSeq, TransType, FromLocationSeq, ToLocationSeq, ItemSeq, LotNo, SerialNo, Qty,
           WorkDate, EntryUser, EntryTime, DeviceInfo, Reason, RefTransSeq
      FROM EVDM_TWMSTrans
     WHERE (@LocationSeq IS NULL OR FromLocationSeq=@LocationSeq OR ToLocationSeq=@LocationSeq)
       AND (@ItemSeq IS NULL OR ItemSeq=@ItemSeq)
       AND (@EntryUser IS NULL OR EntryUser=@EntryUser)
     ORDER BY TransSeq DESC`);
  return rs.recordset;
}

/**
 * 본인 당일 작업 목록 — WorkDate=오늘, RefTransSeq 역참조 존재 시 cancelled=true.
 * 표시용으로 품목명(_TDAItem)·위치코드(EVDM_TWMSLocation)를 LEFT JOIN 병기(findItemLocations/queryStock과 동일 패턴).
 * refTransSeq: 이 행 자체가 취소(정정) 처리로 생성된 행이면 원거래 TransSeq, 아니면 null.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} userSeq
 */
export async function myToday(pool, userSeq) {
  const req = pool.request();
  req.input('UserSeq', sql.Int, Number(userSeq));
  req.input('CompanySeq', sql.Int, COMPANY_SEQ);
  const rs = await req.query(`
    SELECT t.TransSeq, t.TransType,
           t.FromLocationSeq, fl.LocationCode AS FromLocationCode,
           t.ToLocationSeq, tl.LocationCode AS ToLocationCode,
           t.ItemSeq, i.ItemNo, i.ItemName, t.LotNo, t.Qty,
           t.WorkDate, t.EntryUser, t.EntryTime, t.Reason, t.RefTransSeq,
           CASE WHEN EXISTS (SELECT 1 FROM EVDM_TWMSTrans r WHERE r.RefTransSeq=t.TransSeq) THEN 1 ELSE 0 END AS CancelledFlag
      FROM EVDM_TWMSTrans t
      LEFT JOIN EVDM_TWMSLocation fl ON fl.LocationSeq = t.FromLocationSeq
      LEFT JOIN EVDM_TWMSLocation tl ON tl.LocationSeq = t.ToLocationSeq
      LEFT JOIN _TDAItem i ON i.CompanySeq=@CompanySeq AND i.ItemSeq = t.ItemSeq
     WHERE t.EntryUser=@UserSeq AND t.WorkDate=CAST(GETDATE() AS date)
     ORDER BY t.TransSeq DESC`);
  return rs.recordset.map((r) => ({
    transSeq: r.TransSeq,
    transType: r.TransType,
    fromLocationSeq: r.FromLocationSeq,
    fromLocationCode: r.FromLocationCode,
    toLocationSeq: r.ToLocationSeq,
    toLocationCode: r.ToLocationCode,
    itemSeq: r.ItemSeq,
    itemNo: r.ItemNo,
    itemName: r.ItemName,
    lotNo: r.LotNo,
    qty: r.Qty,
    workDate: r.WorkDate,
    entryUser: r.EntryUser,
    entryTime: r.EntryTime,
    reason: r.Reason,
    refTransSeq: r.RefTransSeq,
    cancelled: r.CancelledFlag === 1,
  }));
}

/**
 * 홈 요약 — STAGE(LocationType=4) 재고량/품목수, 최근 7일 EXCEPTION 건수, 본인 당일 건수.
 * 인터페이스 명세는 `homeSummary(pool)`이나 myTodayCount 산출에 본인 식별이 필요해
 * `homeSummary(pool, userSeq)`로 조정(브리프 §Interfaces 단서 — "함수 인자로 userSeq를 받아 산출" 허용).
 * userSeq 미지정 시 myTodayCount=0.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} [userSeq]
 */
export async function homeSummary(pool, userSeq) {
  const req = pool.request();
  req.input('StageType', sql.Int, 4);
  req.input('UserSeq', sql.Int, userSeq == null ? null : Number(userSeq));
  const rs = await req.query(`
    SELECT
      (SELECT ISNULL(SUM(s.Qty),0)
         FROM EVDM_TWMSStock s
         JOIN EVDM_TWMSLocation l ON l.LocationSeq=s.LocationSeq
        WHERE l.LocationType=@StageType AND s.Qty<>0) AS StageQty,
      (SELECT COUNT(DISTINCT s.ItemSeq)
         FROM EVDM_TWMSStock s
         JOIN EVDM_TWMSLocation l ON l.LocationSeq=s.LocationSeq
        WHERE l.LocationType=@StageType AND s.Qty<>0) AS StageItems,
      (SELECT COUNT(*)
         FROM EVDM_TWMSTrans
        WHERE TransType='EXCEPTION' AND EntryTime>=DATEADD(day,-7,GETDATE())) AS Exceptions7d,
      (SELECT COUNT(*)
         FROM EVDM_TWMSTrans
        WHERE @UserSeq IS NOT NULL AND EntryUser=@UserSeq AND WorkDate=CAST(GETDATE() AS date)) AS MyTodayCount`);
  const row = rs.recordset[0];
  return {
    stageQty: Number(row.StageQty),
    stageItems: Number(row.StageItems),
    exceptions7d: Number(row.Exceptions7d),
    myTodayCount: Number(row.MyTodayCount),
  };
}
