// WMS 로케이션 마스터 쓰기 — EVDM_TWMSLocation 전용(신규 테이블만, ERP 원본 불변).
// 패턴: specPrepWrite.mjs (트랜잭션·UPDLOCK). 게이트 WMS_WRITE_ENABLED 기본 OFF.
import { sql } from './db.mjs';
import { buildLocationCode, isValidLocationCode, validateCodeParts, LOC_STATUS, LOCATION_TYPE } from './wmsCodes.mjs';

export function isWmsWriteEnabled() {
  return process.env.WMS_WRITE_ENABLED === 'true';
}

const TYPE_VALUES = new Set(Object.values(LOCATION_TYPE));
const SAVE_ALLOWED_STATUS = new Set([LOC_STATUS.DRAFT, LOC_STATUS.CONFIRMED]);

export function validateLocationInput(p) {
  const whSeq = Number(p?.whSeq);
  if (!Number.isInteger(whSeq) || whSeq <= 0) return { ok: false, error: 'whSeq 필수', code: 'BAD_WH' };
  if (!TYPE_VALUES.has(Number(p?.locationType))) return { ok: false, error: 'locationType 오류', code: 'BAD_TYPE' };
  if (p?.status !== undefined && p?.status !== null && !SAVE_ALLOWED_STATUS.has(Number(p.status))) {
    return { ok: false, error: '폐기는 retire 경로로만', code: 'BAD_STATUS' };
  }
  if (!p?.locationSeq) {
    const parts = validateCodeParts({
      zone: p?.zone, rack: p?.rack, cell: p?.cell, levelNo: p?.levelNo,
    });
    if (!parts.ok) return { ok: false, error: `구성요소 오류: ${parts.part}`, code: 'BAD_CODE' };
  }
  const code = buildLocationCode(whSeq, {
    zone: String(p?.zone ?? ''), rack: String(p?.rack ?? ''),
    cell: String(p?.cell ?? ''), levelNo: String(p?.levelNo ?? '0'),
  });
  if (!isValidLocationCode(code)) return { ok: false, error: `코드 형식 오류: ${code}`, code: 'BAD_CODE' };
  return { ok: true };
}

const SQL_INSERT = `
INSERT INTO EVDM_TWMSLocation
  (CompanySeq, WHSeq, Zone, Rack, Cell, LevelNo, LocationCode, LocationType, Status, SortOrder, IsUse, LastUserSeq)
VALUES (@CompanySeq, @WHSeq, @Zone, @Rack, @Cell, @LevelNo, @LocationCode, @LocationType, @Status, @SortOrder, '1', @UserSeq);
SELECT SCOPE_IDENTITY() AS LocationSeq;`;

// 코드(Zone/Rack/Cell/LevelNo/LocationCode)는 UPDATE 불가 — 방안 §4.2(신설+이관+폐기만)
const SQL_UPDATE = `
UPDATE EVDM_TWMSLocation
   SET LocationType=@LocationType, Status=@Status, SortOrder=@SortOrder,
       LastUserSeq=@UserSeq, LastDateTime=GETDATE()
 WHERE LocationSeq=@LocationSeq AND Status<>9;`;

export async function saveLocation(pool, p, userSeq) {
  const v = validateLocationInput(p);
  if (!v.ok) { const e = new Error(v.error); e.code = v.code; throw e; }
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const req = new sql.Request(tx);
    req.input('CompanySeq', sql.Int, 1);
    req.input('UserSeq', sql.Int, userSeq);
    req.input('LocationType', sql.Int, Number(p.locationType));
    req.input('Status', sql.Int, Number(p.status ?? LOC_STATUS.DRAFT));
    req.input('SortOrder', sql.Int, Number(p.sortOrder ?? 0));
    let locationSeq;
    if (p.locationSeq) {
      req.input('LocationSeq', sql.Int, Number(p.locationSeq));
      const rs = await req.query(SQL_UPDATE);
      if (rs.rowsAffected[0] === 0) {
        const e = new Error('로케이션 없음 또는 폐기됨');
        e.code = 'BAD_TARGET';
        throw e;
      }
      locationSeq = Number(p.locationSeq);
    } else {
      req.input('WHSeq', sql.Int, Number(p.whSeq));
      req.input('Zone', sql.NVarChar(10), String(p.zone));
      req.input('Rack', sql.NVarChar(10), String(p.rack));
      req.input('Cell', sql.NVarChar(10), String(p.cell ?? ''));
      req.input('LevelNo', sql.NVarChar(10), String(p.levelNo ?? '0'));
      req.input('LocationCode', sql.NVarChar(50),
        buildLocationCode(Number(p.whSeq), { zone: p.zone, rack: p.rack, cell: p.cell ?? '', levelNo: p.levelNo ?? '0' }));
      const rs = await req.query(SQL_INSERT);
      locationSeq = Number(rs.recordset[0].LocationSeq);
    }
    await tx.commit();
    return { ok: true, locationSeq };
  } catch (err) {
    try { await tx.rollback(); } catch { /* 무시 */ }
    throw err;
  }
}

const SQL_LOCK_LOCATION = `
SELECT LocationSeq FROM EVDM_TWMSLocation WITH (UPDLOCK, HOLDLOCK) WHERE LocationSeq=@LocationSeq;`;

const SQL_RETIRE_GUARD = `
SELECT
  (SELECT ISNULL(SUM(Qty),0) FROM EVDM_TWMSStock WITH (HOLDLOCK) WHERE LocationSeq=@LocationSeq) AS StockQty,
  (SELECT COUNT(*) FROM EVDM_TWMSCountItem ci WITH (HOLDLOCK)
     JOIN EVDM_TWMSCount c WITH (HOLDLOCK) ON c.CountSeq=ci.CountSeq AND c.Status IN (1,2)
    WHERE ci.LocationSeq=@LocationSeq) AS InCount;`;

export async function retireLocation(pool, locationSeq, userSeq) {
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const l = new sql.Request(tx);
    l.input('LocationSeq', sql.Int, Number(locationSeq));
    const lockRow = (await l.query(SQL_LOCK_LOCATION)).recordset[0];
    if (!lockRow) { try { await tx.rollback(); } catch { /* 무시 */ } return { ok: false, code: 'NOT_FOUND' }; }
    const g = new sql.Request(tx);
    g.input('LocationSeq', sql.Int, Number(locationSeq));
    const row = (await g.query(SQL_RETIRE_GUARD)).recordset[0];
    if (Number(row.StockQty) !== 0) { try { await tx.rollback(); } catch { /* 무시 */ } return { ok: false, code: 'HAS_STOCK' }; }
    if (Number(row.InCount) > 0) { try { await tx.rollback(); } catch { /* 무시 */ } return { ok: false, code: 'IN_COUNT' }; }
    const u = new sql.Request(tx);
    u.input('LocationSeq', sql.Int, Number(locationSeq));
    u.input('UserSeq', sql.Int, userSeq);
    await u.query(`UPDATE EVDM_TWMSLocation SET Status=9, IsUse='0', LastUserSeq=@UserSeq, LastDateTime=GETDATE() WHERE LocationSeq=@LocationSeq`);
    await tx.commit();
    return { ok: true };
  } catch (err) {
    try { await tx.rollback(); } catch { /* 무시 */ }
    throw err;
  }
}
