// frontend/lib/bomHubMgmtWrite.mjs — BOMHub 관리(2003430) 쓰기 도메인.
// 스텝 좌표·봉투 계약 정본: docs/superpowers/specs/_discovery/2026-08-03-bomhub-mgmt-write-audit.md §1-1·§3
// 실행기 구조 선례: ksXmlWrite.mjs execInvoiceCreateChain(:1053). 원본 SP 12종 자체 TRAN 없음(감사 R2) → 여기서 1 TRAN.
//
// 리뷰 Needs-fixes 반영(2026-08-03, 컨트롤러 지시) — I1~I7 / M1~M6:
//  I1 SP 화이트리스트 어서션(ksXmlWrite:155-157 동형) · I2 previous 홉 recordsToRows(Date→YYYYMMDD)
//  I3 checkConflicts를 _checkConflicts로 export(테스트용) · I4 EMPTY_ROWS 가드(1~500행)
//  I5 withMgmtLock 헬퍼(T5는 이것만 사용) · I6 MISSING_KEY fail-loud(트랜잭션 진입 전)
//  I7 fake-driver 실행기 본체 테스트(bomHubMgmtWrite.test.mjs)
//  M1 Object.hasOwn · M2 Object.freeze(중첩 포함) · M3 tx.begin try 안 + 에러계약 JSDoc
//  M4 conflicts{keys,expected,current} · M5 rollback 시 console.warn · M6 BAD_USER 가드
import { sql } from './db.mjs';
import { buildWriteEnvelope, hasErrorRows, firstErrorMessage, recordsToRows } from './ksXmlWrite.mjs';

export const MGMT_PGM_SEQ = 2003430;
export function isMgmtWriteEnabled() { return process.env.BOMHUB_MGMT_WRITE_ENABLED === 'true'; }

let _inFlight = false;
export function tryAcquireMgmtLock() { if (_inFlight) return false; _inFlight = true; return true; }
export function releaseMgmtLock() { _inFlight = false; }

/**
 * I5 — T5(API 라우트)는 execMgmtChain을 직접 부르지 말고 반드시 이 래퍼로 감싼다.
 * in-flight 락 획득 실패 시 DB 접촉 없이 즉시 { ok:false, code:'BUSY' }를 반환하고, 성공 시
 * try/finally로 락을 반드시 해제한다(fn이 throw해도 락이 영구 점유되지 않음).
 * @param {() => Promise<any>} fn - execMgmtChain(...) 호출을 감싸는 콜백
 * @returns {Promise<{ok:false, code:'BUSY'}|any>}
 */
export async function withMgmtLock(fn) {
  if (!tryAcquireMgmtLock()) return { ok: false, code: 'BUSY' };
  try {
    return await fn();
  } finally {
    releaseMgmtLock();
  }
}

/** M2 — 중첩 객체/배열까지 재귀 동결(체인 정의는 모듈 로드 후 절대 변형되면 안 되는 계약 상수). */
function deepFreeze(obj) {
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  }
  return Object.freeze(obj);
}

// ★컨트롤러 확정 정정(2026-08-03): structureDelete.lock.fields는 Evdm_TPDSpecD 실컬럼 4종
// (SpecGroupSerl/ControlNo/ManageCode/SpecDetailName) — SpecGroupName은 그 테이블에 없다.
// T3 fetchStructureLocks(bomHubMgmt.mjs)의 _lock 스냅샷과 대칭이어야 checkConflicts 대조가 성립한다.
export const MGMT_CHAINS = deepFreeze({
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
  // ⚠ BizUnit/SpecSeq는 그리드 행에 자연히 없다(조회 파라미터에만 있음) — T5 라우트가 요청 파라미터에서
  // 각 행에 주입해야 한다. 누락 시 execMgmtChain이 트랜잭션 진입 전 MISSING_KEY로 fail-loud한다(I6).
  structureDelete: {
    serviceSeq: 2002727, blockName: 'DataBlock3', allowedTags: ['D'],
    steps: [{ sp: 'EVDM_SPDSpecStructureDCheck', input: 'original' }, { sp: 'EVDM_SPDSpecStructureSave', input: 'previous' }],
    lock: { table: 'Evdm_TPDSpecD', keys: ['BizUnit','SpecSeq','SpecSerl'], mode: 'fields',
            fields: ['SpecGroupSerl','ControlNo','ManageCode','SpecDetailName'] },
  },
});

/** I1 — 체인 정의(MGMT_CHAINS)에 등재된 SP만 실행 가능(선례 ksXmlWrite.mjs MRP_WRITE_SP_WHITELIST 동형). */
export const MGMT_WRITE_SP_WHITELIST = Object.freeze(new Set(
  Object.values(MGMT_CHAINS).flatMap((c) => c.steps.map((s) => s.sp)),
));

export function _compareLock(mode, snap, current, fields) {
  if (!current) return false; // 행 소멸 = 충돌
  if (mode === 'lastdt') {
    const a = snap?.LastDateTime ? new Date(snap.LastDateTime).getTime() : null;
    const b = current.LastDateTime ? new Date(current.LastDateTime).getTime() : null;
    return a === b;
  }
  return fields.every((f) => String(snap?.[f] ?? '') === String(current[f] ?? ''));
}

/**
 * I3 — 낙관적 락 대조(테스트 export). TRAN 내에서 chain.lock.table을 현재값으로 재조회해
 * row._lock(조회 시점 스냅샷)과 대조한다. WorkingTag='A' 행은 신규행이라 대조 불필요(skip).
 * M4 — 충돌 1건당 { keys, expected, current } 형태로 상세를 남긴다(어느 스냅샷이 어떤 현재값과
 * 어긋났는지 UI/로그가 그대로 보여줄 수 있게).
 */
export async function _checkConflicts(tx, chain, rows) {
  const conflicts = [];
  for (const row of rows) {
    if (!['U','D'].includes(row.WorkingTag)) continue; // A는 대조 불필요
    const req = new sql.Request(tx);
    const where = ['CompanySeq=@cs'];
    req.input('cs', sql.Int, 1);
    chain.lock.keys.forEach((k, i) => { req.input(`k${i}`, typeof row[k] === 'number' ? sql.Int : sql.NVarChar(200), row[k]); where.push(`${k}=@k${i}`); });
    const cols = chain.lock.mode === 'lastdt' ? 'LastDateTime' : chain.lock.fields.join(', ');
    const r = await req.query(`SELECT ${cols} FROM ${chain.lock.table} WHERE ${where.join(' AND ')}`);
    const current = r.recordset[0] ?? null;
    if (!_compareLock(chain.lock.mode, row._lock, current, chain.lock.fields)) {
      conflicts.push({
        keys: Object.fromEntries(chain.lock.keys.map((k) => [k, row[k]])),
        expected: row._lock ?? null,
        current,
      });
    }
  }
  return conflicts;
}

function stripLock(rows) { return rows.map(({ _lock, ...rest }) => rest); }

/**
 * BOMHub 관리(2003430) 쓰기 체인 실행기.
 *
 * **에러 계약(M3)**: 게이트/입력검증(GATE_OFF·BAD_USER·EMPTY_ROWS·BAD_ACTION·BAD_TAG·MISSING_KEY)은
 * 트랜잭션을 열기 **전**에 구조화 실패({ok:false, code})로 반환한다. 트랜잭션 진입 이후의 예견된 실패
 * (CONFLICT 낙관적 락 대조 실패, SP_REJECTED Status≠0)도 반드시 ROLLBACK 후 {ok:false, code}로 반환하며
 * 이 경계 안에서는 throw하지 않는다. 그 밖의 예외(begin/execute/commit 자체 실패, 무동작 커밋 방지 가드
 * 등 인프라성 오류)는 ROLLBACK 시도 후 그대로 throw한다 — 호출자(T5 API 라우트)가 catch해 500으로 매핑한다.
 *
 * @param {import('mssql').ConnectionPool|null} pool
 * @param {'orderInfoSave'|'itemSave'|'commentSave'|'structureDelete'} action
 * @param {object[]} rows - 1~500행. WorkingTag='U'|'D' 행은 chain.lock.keys 전 필드를 보유해야 한다.
 *   structureDelete는 BizUnit/SpecSeq가 그리드 행에 자연히 없으므로(조회 파라미터에만 존재) **T5 라우트가
 *   요청 파라미터에서 각 행에 주입해야 한다** — 누락 시 MISSING_KEY.
 * @param {number} userSeq - 양의 정수(로그인 사용자). 아니면 BAD_USER.
 * @param {{dryRun?:boolean}} [opts]
 * @returns {Promise<
 *   {ok:true, rows:object[], dryRun?:true} |
 *   {ok:false, code:'GATE_OFF'|'BAD_USER'|'EMPTY_ROWS'|'BAD_ACTION'|'BAD_TAG'|'MISSING_KEY'|'CONFLICT'|'SP_REJECTED',
 *    rows?:object[], conflicts?:object[], keys?:string[], detail?:object[], error?:string}
 * >}
 */
export async function execMgmtChain(pool, action, rows, userSeq, opts = {}) {
  if (!isMgmtWriteEnabled()) return { ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (BOMHUB_MGMT_WRITE_ENABLED).' };
  if (!Number.isInteger(userSeq) || userSeq <= 0) { // M6
    return { ok: false, code: 'BAD_USER', error: `userSeq는 양의 정수여야 합니다: ${userSeq}` };
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500) { // I4
    return { ok: false, code: 'EMPTY_ROWS', error: `rows는 1~500건이어야 합니다(현재 ${Array.isArray(rows) ? rows.length : typeof rows})` };
  }
  if (!Object.hasOwn(MGMT_CHAINS, action)) return { ok: false, code: 'BAD_ACTION', error: `알 수 없는 action: ${action}` }; // M1
  const chain = MGMT_CHAINS[action];
  const badTag = rows.find((r) => !chain.allowedTags.includes(r.WorkingTag));
  if (badTag) return { ok: false, code: 'BAD_TAG', error: `허용되지 않는 WorkingTag: ${badTag.WorkingTag}` };

  // I6 — U/D 행이 lock.keys 전 필드를 갖추지 않으면 _checkConflicts가 대조 불가(undefined 키로 조회).
  // 트랜잭션 진입 전 fail-loud(조용한 오조회/오매칭 방지).
  const missingKeyRows = [];
  rows.forEach((r, i) => {
    if (!['U','D'].includes(r.WorkingTag)) return;
    const missing = chain.lock.keys.filter((k) => r[k] === undefined || r[k] === null || r[k] === '');
    if (missing.length) missingKeyRows.push({ index: i, missing });
  });
  if (missingKeyRows.length) return { ok: false, code: 'MISSING_KEY', keys: chain.lock.keys, detail: missingKeyRows };

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(); // M3 — begin도 try 안(실패 시 catch에서 무해 rollback 시도 후 throw)
    const conflicts = await _checkConflicts(tx, chain, rows);
    if (conflicts.length) {
      await tx.rollback();
      console.warn(`[bomHubMgmtWrite] ${action}/lock-check rolled back (CONFLICT ${conflicts.length}건)`); // M5
      return { ok: false, code: 'CONFLICT', conflicts };
    }

    let prevRows = null;
    let lastRows = null;
    for (const step of chain.steps) {
      if (!MGMT_WRITE_SP_WHITELIST.has(step.sp)) { // I1
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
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
      if (hasErrorRows(out)) {
        await tx.rollback();
        console.warn(`[bomHubMgmtWrite] ${action}/${step.sp} rolled back (Status != 0)`); // M5
        return { ok: false, code: 'SP_REJECTED', rows: out, error: firstErrorMessage(out) };
      }
      if (out.length === 0 && step !== chain.steps[chain.steps.length - 1]) {
        throw new Error(`${step.sp} 0행 — 봉투 미적중 의심(감사 R8), 무동작 커밋 방지 중단`);
      }
      prevRows = recordsToRows(out); // I2 — 다음 홉 입력은 Date→YYYYMMDD 정규화된 형태로
      lastRows = out;
    }
    if (opts.dryRun) { await tx.rollback(); return { ok: true, dryRun: true, rows: lastRows }; }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try { await tx.rollback(); } catch (e2) { err.rollbackFailed = true; }
    throw err;
  }
}
