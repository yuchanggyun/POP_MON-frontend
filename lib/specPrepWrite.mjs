// frontend/lib/specPrepWrite.mjs
// BOMHub 투입준비 입력 — 서버 전용 쓰기. 신규 2테이블에만 DML(ERP 원본 불변).
// UPSERT + 필드별 자동 이력, 단일 트랜잭션. 게이트 PREP_WRITE_ENABLED.
import { sql } from './db.mjs';
import { diffPrepFields } from './specPrepCodes.mjs';

/** 쓰기 게이트 — 기본 OFF */
export function isPrepWriteEnabled() {
  return process.env.PREP_WRITE_ENABLED === 'true';
}

const SQL_SELECT_CURRENT = `
SELECT PrepStatus, PendingReason, ReplyNote, OwnerUserSeq, DueDate
  FROM EVDM_TPDSpecPrepItem WITH (UPDLOCK, HOLDLOCK)
 WHERE CompanySeq=@CompanySeq AND OrderInfoSeq=@OrderInfoSeq AND SpecSerl=@SpecSerl`;

const SQL_UPSERT = `
UPDATE EVDM_TPDSpecPrepItem
   SET PrepStatus=@PrepStatus, PendingReason=@PendingReason, ReplyNote=@ReplyNote,
       OwnerUserSeq=@OwnerUserSeq, DueDate=@DueDate, LastUserSeq=@UserSeq, LastDateTime=GETDATE()
 WHERE CompanySeq=@CompanySeq AND OrderInfoSeq=@OrderInfoSeq AND SpecSerl=@SpecSerl;
IF @@ROWCOUNT = 0
  INSERT INTO EVDM_TPDSpecPrepItem
    (CompanySeq, OrderInfoSeq, SpecSerl, PrepStatus, PendingReason, ReplyNote, OwnerUserSeq, DueDate, LastUserSeq, LastDateTime)
  VALUES (@CompanySeq, @OrderInfoSeq, @SpecSerl, @PrepStatus, @PendingReason, @ReplyNote, @OwnerUserSeq, @DueDate, @UserSeq, GETDATE());`;

const SQL_INSERT_LOG = `
INSERT INTO EVDM_TPDSpecPrepLog
  (CompanySeq, TargetType, OrderInfoSeq, SpecSerl, FieldName, OldValue, NewValue, UserSeq, ChangeDateTime)
VALUES (@CompanySeq, 'I', @OrderInfoSeq, @SpecSerl, @FieldName, @OldValue, @NewValue, @UserSeq, GETDATE());`;

function bindKey(req, p) {
  req.input('CompanySeq', sql.Int, p.companySeq);
  req.input('OrderInfoSeq', sql.Int, p.orderInfoSeq);
  req.input('SpecSerl', sql.Int, p.specSerl);
}

function normOptInt(v) { return (v === null || v === undefined || v === '') ? null : Number(v); }
function normOptStr(v) { return (v === null || v === undefined) ? null : String(v); }

/**
 * 관리그룹 1행 UPSERT + 바뀐 필드 이력. 단일 트랜잭션.
 * @returns {Promise<{ok:true, changed:number}>} changed = 기록된 이력 행수
 */
export async function savePrepItem(pool, p, userSeq) {
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();

    // 1) 현재값 (UPDLOCK — 동시 저장 직렬화)
    const selReq = new sql.Request(tx);
    bindKey(selReq, p);
    const cur = (await selReq.query(SQL_SELECT_CURRENT)).recordset[0] || null;

    // 2) 새 값 (정규화)
    const next = {
      PrepStatus: normOptInt(p.prepStatus),
      PendingReason: normOptStr(p.pendingReason),
      ReplyNote: normOptStr(p.replyNote),
      OwnerUserSeq: normOptInt(p.ownerUserSeq),
      DueDate: normOptStr(p.dueDate),
    };

    // 3) 필드 diff → 이력
    const diffs = diffPrepFields(cur, next);
    for (const d of diffs) {
      const logReq = new sql.Request(tx);
      bindKey(logReq, p);
      logReq.input('FieldName', sql.NVarChar(50), d.field);
      logReq.input('OldValue', sql.NVarChar(1000), d.oldValue === '' ? null : d.oldValue);
      logReq.input('NewValue', sql.NVarChar(1000), d.newValue === '' ? null : d.newValue);
      logReq.input('UserSeq', sql.Int, userSeq);
      await logReq.query(SQL_INSERT_LOG);
    }

    // 4) UPSERT (diff가 0이어도 LastUserSeq/LastDateTime 갱신)
    const upReq = new sql.Request(tx);
    bindKey(upReq, p);
    upReq.input('PrepStatus', sql.Int, next.PrepStatus);
    upReq.input('PendingReason', sql.NVarChar(1000), next.PendingReason);
    upReq.input('ReplyNote', sql.NVarChar(1000), next.ReplyNote);
    upReq.input('OwnerUserSeq', sql.Int, next.OwnerUserSeq);
    upReq.input('DueDate', sql.NVarChar(8), next.DueDate);
    upReq.input('UserSeq', sql.Int, userSeq);
    await upReq.query(SQL_UPSERT);

    await tx.commit();
    return { ok: true, changed: diffs.length };
  } catch (err) {
    try { await tx.rollback(); } catch { /* begin 실패/이미 롤백 무시 */ }
    throw err;
  }
}
