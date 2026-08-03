// frontend/lib/bomHubMgmtWrite.mjs — BOMHub 관리(2003430) 쓰기 도메인.
// 스텝 좌표·봉투 계약 정본: docs/superpowers/specs/_discovery/2026-08-03-bomhub-mgmt-write-audit.md §1-1·§3
// 실행기 구조 선례: ksXmlWrite.mjs execInvoiceCreateChain(:1053). 원본 SP 12종 자체 TRAN 없음(감사 R2) → 여기서 1 TRAN.
import { sql } from './db.mjs';
import { buildWriteEnvelope, hasErrorRows, firstErrorMessage } from './ksXmlWrite.mjs';

export const MGMT_PGM_SEQ = 2003430;
export function isMgmtWriteEnabled() { return process.env.BOMHUB_MGMT_WRITE_ENABLED === 'true'; }

let _inFlight = false;
export function tryAcquireMgmtLock() { if (_inFlight) return false; _inFlight = true; return true; }
export function releaseMgmtLock() { _inFlight = false; }

// ★컨트롤러 확정 정정(2026-08-03): structureDelete.lock.fields는 Evdm_TPDSpecD 실컬럼 4종
// (SpecGroupSerl/ControlNo/ManageCode/SpecDetailName) — SpecGroupName은 그 테이블에 없다.
// T3 fetchStructureLocks(bomHubMgmt.mjs)의 _lock 스냅샷과 대칭이어야 checkConflicts 대조가 성립한다.
export const MGMT_CHAINS = {
  orderInfoSave: {
    serviceSeq: 2002728, blockName: 'DataBlock2', allowedTags: ['A','U','D'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoCheck', input: 'original' }, { sp: 'EVDM_SPDSpecOrderInfoSave', input: 'original' }],
    lock: { table: 'Evdm_TPDSpecOrderInfo', keys: ['OrderInfoSeq'], mode: 'lastdt', fields: [] },
  },
  itemSave: {
    serviceSeq: 2002732, blockName: 'DataBlock4', allowedTags: ['U'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoItemCheck', input: 'original' }, { sp: 'EVDM_SPDSpecOrderInfoItemSave', input: 'original' }],
    lock: { table: 'Evdm_TPDSpecOrderInfoItem', keys: ['OrderInfoSeq','SpecSerl'], mode: 'lastdt', fields: [] },
  },
  commentSave: {
    serviceSeq: 2002732, blockName: 'DataBlock4', allowedTags: ['A','U'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoItemCommentSave', input: 'original' }],
    lock: { table: 'EVDM_TPDBomPartInfo', keys: ['BizUnit','ItemNo'], mode: 'lastdt', fields: [] },
  },
  structureDelete: {
    serviceSeq: 2002727, blockName: 'DataBlock3', allowedTags: ['D'],
    steps: [{ sp: 'EVDM_SPDSpecStructureDCheck', input: 'original' }, { sp: 'EVDM_SPDSpecStructureSave', input: 'previous' }],
    lock: { table: 'Evdm_TPDSpecD', keys: ['BizUnit','SpecSeq','SpecSerl'], mode: 'fields',
            fields: ['SpecGroupSerl','ControlNo','ManageCode','SpecDetailName'] },
  },
};

export function _compareLock(mode, snap, current, fields) {
  if (!current) return false; // 행 소멸 = 충돌
  if (mode === 'lastdt') {
    const a = snap?.LastDateTime ? new Date(snap.LastDateTime).getTime() : null;
    const b = current.LastDateTime ? new Date(current.LastDateTime).getTime() : null;
    return a === b;
  }
  return fields.every((f) => String(snap?.[f] ?? '') === String(current[f] ?? ''));
}

async function checkConflicts(tx, chain, rows) {
  const conflicts = [];
  for (const row of rows) {
    if (!['U','D'].includes(row.WorkingTag)) continue; // A는 대조 불필요
    const req = new sql.Request(tx);
    const where = ['CompanySeq=@cs'];
    req.input('cs', sql.Int, 1);
    chain.lock.keys.forEach((k, i) => { req.input(`k${i}`, typeof row[k] === 'number' ? sql.Int : sql.NVarChar(200), row[k]); where.push(`${k}=@k${i}`); });
    const cols = chain.lock.mode === 'lastdt' ? 'LastDateTime' : chain.lock.fields.join(', ');
    const r = await req.query(`SELECT ${cols} FROM ${chain.lock.table} WHERE ${where.join(' AND ')}`);
    if (!_compareLock(chain.lock.mode, row._lock, r.recordset[0] ?? null, chain.lock.fields)) {
      conflicts.push({ keys: Object.fromEntries(chain.lock.keys.map((k) => [k, row[k]])) });
    }
  }
  return conflicts;
}

function stripLock(rows) { return rows.map(({ _lock, ...rest }) => rest); }

export async function execMgmtChain(pool, action, rows, userSeq, opts = {}) {
  if (!isMgmtWriteEnabled()) return { ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (BOMHUB_MGMT_WRITE_ENABLED).' };
  const chain = MGMT_CHAINS[action];
  if (!chain) return { ok: false, code: 'BAD_ACTION', error: `알 수 없는 action: ${action}` };
  const badTag = rows.find((r) => !chain.allowedTags.includes(r.WorkingTag));
  if (badTag) return { ok: false, code: 'BAD_TAG', error: `허용되지 않는 WorkingTag: ${badTag.WorkingTag}` };

  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const conflicts = await checkConflicts(tx, chain, rows);
    if (conflicts.length) { await tx.rollback(); return { ok: false, code: 'CONFLICT', conflicts }; }

    let prevRows = null;
    let lastRows = null;
    for (const step of chain.steps) {
      const stepRows = step.input === 'previous' && prevRows ? prevRows : stripLock(rows);
      const envelope = buildWriteEnvelope(stepRows, chain.blockName);
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), envelope);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq ?? chain.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, MGMT_PGM_SEQ);
      const result = await req.execute(step.sp);
      const out = result.recordset ?? [];
      if (hasErrorRows(out)) { await tx.rollback(); return { ok: false, code: 'SP_REJECTED', rows: out, error: firstErrorMessage(out) }; }
      if (out.length === 0 && step !== chain.steps[chain.steps.length - 1]) {
        throw new Error(`${step.sp} 0행 — 봉투 미적중 의심(감사 R8), 무동작 커밋 방지 중단`);
      }
      prevRows = out; lastRows = out;
    }
    if (opts.dryRun) { await tx.rollback(); return { ok: true, dryRun: true, rows: lastRows }; }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try { await tx.rollback(); } catch (e2) { err.rollbackFailed = true; }
    throw err;
  }
}
