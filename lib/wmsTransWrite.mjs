// WMS 수불 기록 실행기 — EVDM_TWMSTrans append + EVDM_TWMSStock upsert. 신규 테이블만(ERP 불변).
// 순수 검증부(이 파일 상단) + DB 실행부(Task 2). 게이트는 wmsLocationWrite.isWmsWriteEnabled 재사용.
import { sql } from './db.mjs';

export const TRANS_RULES = {
  PUTAWAY: { from: false, to: true, stock: true },
  MOVE: { from: true, to: true, stock: true },
  PICK: { from: true, to: false, stock: true },
  EXCEPTION: { from: true, to: false, stock: false }, // 불일치 신고 — 재고 무변동
};

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function posInt(v) { return Number.isInteger(Number(v)) && Number(v) > 0; }

export function validateTransInput(p) {
  const rule = TRANS_RULES[p?.transType];
  if (!rule) return { ok: false, error: 'transType 오류', code: 'BAD_TYPE' };
  if (!RE_UUID.test(String(p?.clientReqId ?? ''))) return { ok: false, error: 'clientReqId UUID 필수', code: 'BAD_REQID' };
  if (!posInt(p?.itemSeq)) return { ok: false, error: 'itemSeq 필수', code: 'BAD_ITEM' };
  const q = Number(p?.qty);
  if (!Number.isFinite(q) || q <= 0 || Math.abs(q * 1e5 - Math.round(q * 1e5)) > 1e-6) {
    return { ok: false, error: 'qty는 양수(소수 5자리 이내)', code: 'BAD_QTY' };
  }
  if (rule.from ? !posInt(p?.fromLocationSeq) : p?.fromLocationSeq != null) {
    return { ok: false, error: 'fromLocationSeq 룰 위반', code: 'BAD_FROM' };
  }
  if (rule.to ? !posInt(p?.toLocationSeq) : p?.toLocationSeq != null) {
    return { ok: false, error: 'toLocationSeq 룰 위반', code: 'BAD_TO' };
  }
  if (p.transType === 'MOVE' && Number(p.fromLocationSeq) === Number(p.toLocationSeq)) {
    return { ok: false, error: 'MOVE는 from≠to', code: 'BAD_TO' };
  }
  if (p?.lotNo != null && String(p.lotNo).length > 30) return { ok: false, error: 'lotNo 30자 초과', code: 'BAD_LOT' };
  const reason = p?.reason == null ? '' : String(p.reason);
  if (p.transType === 'EXCEPTION' && reason.trim() === '') return { ok: false, error: 'EXCEPTION은 사유 필수', code: 'BAD_REASON' };
  if (reason.length > 500) return { ok: false, error: '사유 500자 초과', code: 'BAD_REASON' };
  return { ok: true };
}

// ── DB 실행부 ─────────────────────────────────────────────
const SQL_DUP = `SELECT TransSeq FROM EVDM_TWMSTrans WHERE ClientReqId=@ClientReqId;`;
const SQL_LOC = `SELECT LocationSeq, Status FROM EVDM_TWMSLocation WHERE LocationSeq=@Seq;`;
const SQL_FROZEN = `
SELECT TOP 1 1 AS f FROM EVDM_TWMSCountItem ci
  JOIN EVDM_TWMSCount c WITH (HOLDLOCK) ON c.CountSeq=ci.CountSeq AND c.Status IN (1,2)
 WHERE ci.LocationSeq IN (@FromSeq, @ToSeq);`;
const SQL_STOCK_LOCK = `
SELECT Qty FROM EVDM_TWMSStock WITH (UPDLOCK, HOLDLOCK)
 WHERE LocationSeq=@Loc AND ItemSeq=@ItemSeq AND LotNo=@LotNo AND SerialNo='';`;
const SQL_STOCK_MINUS = `
UPDATE EVDM_TWMSStock SET Qty=Qty-@Qty, LastDateTime=GETDATE()
 WHERE LocationSeq=@Loc AND ItemSeq=@ItemSeq AND LotNo=@LotNo AND SerialNo='';`;
const SQL_STOCK_PLUS = `
UPDATE EVDM_TWMSStock SET Qty=Qty+@Qty, LastDateTime=GETDATE()
 WHERE LocationSeq=@Loc AND ItemSeq=@ItemSeq AND LotNo=@LotNo AND SerialNo='';
IF @@ROWCOUNT = 0
  INSERT INTO EVDM_TWMSStock (CompanySeq, LocationSeq, ItemSeq, LotNo, SerialNo, Qty)
  VALUES (1, @Loc, @ItemSeq, @LotNo, '', @Qty);`;
const SQL_INSERT_TRANS = `
INSERT INTO EVDM_TWMSTrans
  (CompanySeq, TransType, FromLocationSeq, ToLocationSeq, ItemSeq, LotNo, SerialNo, Qty,
   WorkDate, EntryUser, DeviceInfo, Reason, ClientReqId, RefTransSeq)
VALUES (1, @TransType, @FromSeq, @ToSeq, @ItemSeq, @LotNo, '', @Qty,
   CAST(GETDATE() AS date), @UserSeq, @DeviceInfo, @Reason, @ClientReqId, @RefTransSeq);
SELECT SCOPE_IDENTITY() AS TransSeq;`;

function err(code, msg, extra) { const e = new Error(msg); e.code = code; Object.assign(e, extra); return e; }
function bindStockKey(req, loc, p) {
  req.input('Loc', sql.Int, loc);
  req.input('ItemSeq', sql.Int, Number(p.itemSeq));
  req.input('LotNo', sql.NVarChar(30), p.lotNo == null ? '' : String(p.lotNo));
  req.input('Qty', sql.Decimal(19, 5), Number(p.qty));
}

async function assertLocationsOk(tx, seqs) {
  for (const seq of seqs) {
    if (seq == null) continue;
    const r = new sql.Request(tx);
    r.input('Seq', sql.Int, Number(seq));
    const row = (await r.query(SQL_LOC)).recordset[0];
    if (!row) throw err('BAD_LOCATION', `로케이션 없음: ${seq}`);
    if (Number(row.Status) !== 1) throw err('LOC_NOT_CONFIRMED', `확정 로케이션이 아님: ${seq}`);
  }
}
async function assertNotFrozen(tx, fromSeq, toSeq) {
  const r = new sql.Request(tx);
  r.input('FromSeq', sql.Int, fromSeq == null ? -1 : Number(fromSeq));
  r.input('ToSeq', sql.Int, toSeq == null ? -1 : Number(toSeq));
  if ((await r.query(SQL_FROZEN)).recordset.length) throw err('FROZEN', '실사 진행 중 로케이션');
}
// 관련 재고 슬롯을 정본 순서(LocationSeq 오름차순)로 선잠금 — 교차 MOVE 데드락·중복 INSERT 경합 원천 차단
async function lockStockSlots(tx, p, locSeqs) {
  const qtys = new Map();
  for (const loc of [...new Set(locSeqs.filter(v => v != null).map(Number))].sort((a, b) => a - b)) {
    const r = new sql.Request(tx);
    bindStockKey(r, loc, p);
    const row = (await r.query(SQL_STOCK_LOCK)).recordset[0];
    qtys.set(loc, row ? Number(row.Qty) : 0);
  }
  return qtys;
}
async function insertTransRow(tx, p, userSeq, deviceInfo, refTransSeq) {
  const r = new sql.Request(tx);
  r.input('TransType', sql.NVarChar(20), p.transType);
  r.input('FromSeq', sql.Int, p.fromLocationSeq == null ? null : Number(p.fromLocationSeq));
  r.input('ToSeq', sql.Int, p.toLocationSeq == null ? null : Number(p.toLocationSeq));
  r.input('ItemSeq', sql.Int, Number(p.itemSeq));
  r.input('LotNo', sql.NVarChar(30), p.lotNo == null ? '' : String(p.lotNo));
  r.input('Qty', sql.Decimal(19, 5), Number(p.qty));
  r.input('UserSeq', sql.Int, userSeq);
  r.input('DeviceInfo', sql.NVarChar(200), deviceInfo == null ? null : String(deviceInfo).slice(0, 200));
  r.input('Reason', sql.NVarChar(500), p.reason ? String(p.reason) : null);
  r.input('ClientReqId', sql.NVarChar(36), String(p.clientReqId));
  r.input('RefTransSeq', sql.BigInt, refTransSeq == null ? null : refTransSeq);
  return Number((await r.query(SQL_INSERT_TRANS)).recordset[0].TransSeq);
}
// 재고 반영: minusLoc 잠금·잔량검증은 호출부에서 선행. 여기선 적용만.
async function applyStock(tx, p, minusLoc, plusLoc) {
  if (minusLoc != null) { const r = new sql.Request(tx); bindStockKey(r, Number(minusLoc), p); await r.query(SQL_STOCK_MINUS); }
  if (plusLoc != null) { const r = new sql.Request(tx); bindStockKey(r, Number(plusLoc), p); await r.query(SQL_STOCK_PLUS); }
}

export async function execTrans(pool, p, userSeq, deviceInfo) {
  const v = validateTransInput(p);
  if (!v.ok) throw err(v.code, v.error);
  // 멱등 선체크 (경합 시 INSERT UNIQUE 위반을 2차 방어로 캐치)
  const dup = pool.request();
  dup.input('ClientReqId', sql.NVarChar(36), String(p.clientReqId));
  const d = (await dup.query(SQL_DUP)).recordset[0];
  if (d) return { ok: true, transSeq: Number(d.TransSeq), duplicated: true };

  const rule = TRANS_RULES[p.transType];
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    await assertLocationsOk(tx, [p.fromLocationSeq, p.toLocationSeq]);
    if (rule.stock) await assertNotFrozen(tx, p.fromLocationSeq, p.toLocationSeq);
    if (rule.stock) {
      const qtys = await lockStockSlots(tx, p, [rule.from ? p.fromLocationSeq : null, rule.to ? p.toLocationSeq : null]);
      if (rule.from && qtys.get(Number(p.fromLocationSeq)) < Number(p.qty)) {
        throw err('INSUFFICIENT', '재고 부족', { curQty: qtys.get(Number(p.fromLocationSeq)) });
      }
    }
    const transSeq = await insertTransRow(tx, p, userSeq, deviceInfo, null);
    if (rule.stock) await applyStock(tx, p, rule.from ? p.fromLocationSeq : null, rule.to ? p.toLocationSeq : null);
    await tx.commit();
    return { ok: true, transSeq };
  } catch (e) {
    try { await tx.rollback(); } catch { /* 무시 */ }
    if (e?.number === 2601 || e?.number === 2627) {
      const msg = String(e?.message ?? '');
      if (msg.includes('UX_TWMSTr_Req')) {
        const dup2 = pool.request();
        dup2.input('ClientReqId', sql.NVarChar(36), String(p.clientReqId));
        const d2 = (await dup2.query(SQL_DUP)).recordset[0];
        if (d2) return { ok: true, transSeq: Number(d2.TransSeq), duplicated: true };
      }
    }
    throw e;
  }
}

const CANCELABLE = new Set(['PUTAWAY', 'MOVE', 'PICK']);
export async function cancelTrans(pool, { transSeq, reason, clientReqId }, userSeq) {
  if (!RE_UUID.test(String(clientReqId ?? ''))) throw err('BAD_REQID', 'clientReqId UUID 필수');
  if (!reason || !String(reason).trim()) throw err('BAD_REASON', '취소 사유 필수');
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const g = new sql.Request(tx);
    g.input('TransSeq', sql.BigInt, Number(transSeq));
    const o = (await g.query(`
      SELECT TransSeq, TransType, FromLocationSeq, ToLocationSeq, ItemSeq, LotNo, Qty, WorkDate, EntryUser, RefTransSeq,
             CASE WHEN WorkDate=CAST(GETDATE() AS date) THEN 1 ELSE 0 END AS IsToday
        FROM EVDM_TWMSTrans WITH (UPDLOCK, HOLDLOCK) WHERE TransSeq=@TransSeq;
      SELECT TOP 1 1 AS c FROM EVDM_TWMSTrans WITH (HOLDLOCK) WHERE RefTransSeq=@TransSeq;`)).recordsets;
    const orig = o[0][0];
    if (!orig) throw err('BAD_TARGET', '원거래 없음');
    if (!CANCELABLE.has(orig.TransType)) throw err('BAD_TYPE', '취소 불가 유형');
    if (orig.RefTransSeq != null) throw err('BAD_TYPE', '정정 기록은 취소 불가 — 재입력으로 처리');
    if (o[1].length) throw err('ALREADY_CANCELLED', '이미 정정된 거래');
    if (Number(orig.EntryUser) !== Number(userSeq) || Number(orig.IsToday) !== 1) throw err('NOT_OWNER_TODAY', '본인·당일 거래만 취소 가능');
    await assertNotFrozen(tx, orig.FromLocationSeq, orig.ToLocationSeq);
    // 역반영: 원거래의 정반대. plus됐던 곳(to)에서 빼야 하므로 그 잔량을 잠금·검증.
    const p = { transType: orig.TransType, fromLocationSeq: orig.FromLocationSeq, toLocationSeq: orig.ToLocationSeq,
      itemSeq: orig.ItemSeq, lotNo: orig.LotNo, qty: Number(orig.Qty), reason: String(reason), clientReqId };
    const rule = TRANS_RULES[orig.TransType];
    const qtys = await lockStockSlots(tx, p, [orig.FromLocationSeq, orig.ToLocationSeq]);
    if (rule.to && qtys.get(Number(orig.ToLocationSeq)) < Number(orig.Qty)) {
      throw err('INSUFFICIENT', '취소 역반영 불가(대상 재고 부족)', { curQty: qtys.get(Number(orig.ToLocationSeq)) });
    }
    const newSeq = await insertTransRow(tx, p, userSeq, 'CANCEL', Number(orig.TransSeq));
    await applyStock(tx, p, rule.to ? orig.ToLocationSeq : null, rule.from ? orig.FromLocationSeq : null); // 반전 적용
    await tx.commit();
    return { ok: true, transSeq: newSeq };
  } catch (e) {
    try { await tx.rollback(); } catch { /* 무시 */ }
    throw e;
  }
}
