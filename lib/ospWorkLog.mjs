// 외주공정 작업 시작/종료 로그 — 순수 로직 + DB 함수. ERP 무접촉(우리 소유 테이블만).
import { getPool, sql } from './db.mjs';
import { ownershipVerdict } from './erp/ospScope.mjs';
import { buildPauseInsert, buildPauseClose, sessionState, actualWorkMinutes } from './ospPause.mjs';

export const PROCS = { 256: '가공', 257: '열처리', 258: '연삭' };

export function isWriteEnabled() {
  const v = String(process.env.OSP_WORKLOG_WRITE_ENABLED || '').trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'on';
}

export function sessionStatus(row) {
  return row && row.EndTime ? 'done' : 'active';
}

export function durationMinutes(startTime, endTime) {
  if (!startTime || !endTime) return null;
  const ms = new Date(endTime).getTime() - new Date(startTime).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  return Math.round(ms / 60000);
}

export function validateStart({ planNo, proc, qty }) {
  const errs = [];
  if (!planNo) errs.push('생산계획번호 필수');
  if (![256, 257, 258].includes(Number(proc))) errs.push('공정코드(256/257/258) 필요');
  if (!(Number(qty) > 0)) errs.push('수량은 1 이상');
  return errs;
}

export function validateTimeOrder(startTime, endTime) {
  if (startTime && endTime && new Date(endTime).getTime() < new Date(startTime).getTime()) {
    return ['종료시각은 시작시각 이후여야 함'];
  }
  return [];
}

export function aggregateActive(rows) {
  const m = {};
  for (const r of rows || []) {
    if (r.EndTime) continue; // 진행중만
    const key = `${r.WanNo || ''}|${r.ProcSeq}`;
    if (!m[key]) m[key] = { wanNo: r.WanNo, proc: Number(r.ProcSeq), activeCount: 0, lastStart: null };
    m[key].activeCount += 1;
    const s = r.StartTime ? new Date(r.StartTime).getTime() : 0;
    if (!m[key].lastStart || s > new Date(m[key].lastStart).getTime()) m[key].lastStart = r.StartTime;
  }
  return m;
}

export function buildStartInsert({ companySeq = 1, planNo, wanNo = null, wanItemSeq = null, proc, qty, startTime, note = null, regUser = 'WEB', custSeq = null }) {
  return {
    text: `INSERT INTO EVDM_TPDOSPWorkLog
             (CompanySeq, ProdPlanNo, WanNo, WanItemSeq, ProcSeq, Qty, StartTime, EndTime, Note, RegUser, RegDate, CustSeq)
           OUTPUT INSERTED.LogSeq
           VALUES (@CompanySeq, @ProdPlanNo, @WanNo, @WanItemSeq, @ProcSeq, @Qty, @StartTime, NULL, @Note, @RegUser, GETDATE(), @CustSeq)`,
    inputs: [
      { name: 'CompanySeq', type: 'Int', value: Number(companySeq) },
      { name: 'ProdPlanNo', type: 'NVarChar', value: String(planNo) },
      { name: 'WanNo', type: 'NVarChar', value: wanNo },
      { name: 'WanItemSeq', type: 'Int', value: wanItemSeq == null ? null : Number(wanItemSeq) },
      { name: 'ProcSeq', type: 'Int', value: Number(proc) },
      { name: 'Qty', type: 'Int', value: Number(qty) },
      { name: 'StartTime', type: 'DateTime', value: new Date(startTime) },
      { name: 'Note', type: 'NVarChar', value: note },
      { name: 'RegUser', type: 'NVarChar', value: regUser },
      { name: 'CustSeq', type: 'Int', value: custSeq == null ? null : Number(custSeq) },
    ],
  };
}

export function buildEndUpdate({ logSeq, endTime }) {
  return {
    text: `UPDATE EVDM_TPDOSPWorkLog SET EndTime=@EndTime WHERE LogSeq=@LogSeq AND EndTime IS NULL`,
    inputs: [
      { name: 'EndTime', type: 'DateTime', value: new Date(endTime) },
      { name: 'LogSeq', type: 'Int', value: Number(logSeq) },
    ],
  };
}

export function buildUpdate({ logSeq, qty, startTime, endTime, note }) {
  const sets = [];
  const inputs = [{ name: 'LogSeq', type: 'Int', value: Number(logSeq) }];
  if (qty != null) { sets.push('Qty=@Qty'); inputs.push({ name: 'Qty', type: 'Int', value: Number(qty) }); }
  if (startTime != null) { sets.push('StartTime=@StartTime'); inputs.push({ name: 'StartTime', type: 'DateTime', value: new Date(startTime) }); }
  if (endTime !== undefined) { sets.push('EndTime=@EndTime'); inputs.push({ name: 'EndTime', type: 'DateTime', value: endTime == null ? null : new Date(endTime) }); }
  if (note != null) { sets.push('Note=@Note'); inputs.push({ name: 'Note', type: 'NVarChar', value: note }); }
  return { text: `UPDATE EVDM_TPDOSPWorkLog SET ${sets.join(', ')} WHERE LogSeq=@LogSeq`, inputs };
}

export function buildDelete({ logSeq }) {
  return {
    text: `DELETE FROM EVDM_TPDOSPWorkLogPause WHERE LogSeq=@LogSeq;
           DELETE FROM EVDM_TPDOSPWorkLog WHERE LogSeq=@LogSeq`,
    inputs: [{ name: 'LogSeq', type: 'Int', value: Number(logSeq) }],
  };
}

// ── DB 실행 (우리 소유 테이블만) ──────────────────────────
async function run({ text, inputs }) {
  const pool = await getPool();
  const req = pool.request();
  for (const p of inputs) req.input(p.name, sql[p.type], p.value);
  return req.query(text);
}

// 저장된 세션의 StartTime + CustSeq(소유권 검증용)
async function getRowOwner(logSeq) {
  const pool = await getPool();
  const r = await pool.request().input('id', sql.Int, Number(logSeq))
    .query('SELECT StartTime, CustSeq FROM EVDM_TPDOSPWorkLog WHERE LogSeq=@id');
  return r.recordset && r.recordset[0] ? r.recordset[0] : null;
}

// 소유권/상태 판정용 메타 (StartTime, EndTime, CustSeq, 열린중단 수)
async function getSessionMeta(logSeq) {
  const pool = await getPool();
  const r = await pool.request().input('id', sql.Int, Number(logSeq)).query(`
    SELECT w.StartTime, w.EndTime, w.CustSeq,
           (SELECT COUNT(*) FROM EVDM_TPDOSPWorkLogPause p WHERE p.LogSeq=w.LogSeq AND p.PauseEnd IS NULL) AS OpenPause
    FROM EVDM_TPDOSPWorkLog w WHERE w.LogSeq=@id`);
  return r.recordset && r.recordset[0] ? r.recordset[0] : null;
}

export async function getActiveSessions(companySeq = 1, custSeq = null) {
  const pool = await getPool();
  const req = pool.request().input('c', sql.Int, Number(companySeq));
  let where = 'CompanySeq=@c AND EndTime IS NULL';
  if (custSeq != null) { req.input('cust', sql.Int, Number(custSeq)); where += ' AND CustSeq=@cust'; }
  const r = await req.query(`SELECT LogSeq, ProdPlanNo, WanNo, WanItemSeq, ProcSeq, Qty, StartTime, EndTime
            FROM EVDM_TPDOSPWorkLog WHERE ${where}`);
  return r.recordset;
}

export async function getSessions({ companySeq = 1, planNo, proc, custSeq = null }) {
  const pool = await getPool();
  const req = pool.request()
    .input('c', sql.Int, Number(companySeq))
    .input('p', sql.NVarChar, String(planNo))
    .input('pr', sql.Int, Number(proc));
  let where = 'CompanySeq=@c AND ProdPlanNo=@p AND ProcSeq=@pr';
  if (custSeq != null) { req.input('cust', sql.Int, Number(custSeq)); where += ' AND CustSeq=@cust'; }
  const r = await req.query(`SELECT LogSeq, ProdPlanNo, WanNo, ProcSeq, Qty, StartTime, EndTime, Note, RegUser, RegDate
            FROM EVDM_TPDOSPWorkLog WHERE ${where} ORDER BY StartTime, LogSeq`);
  return r.recordset;
}

const GATED = { ok: false, gated: true, message: '쓰기 비활성(OSP_WORKLOG_WRITE_ENABLED=off)' };

export async function startSession(args) {
  if (!isWriteEnabled()) return GATED;
  const errs = validateStart(args);
  if (errs.length) return { ok: false, error: errs.join(', ') };
  const r = await run(buildStartInsert(args));
  return { ok: true, logSeq: r.recordset && r.recordset[0] ? r.recordset[0].LogSeq : null };
}

export async function endSession({ logSeq, endTime, scope = null }) {
  if (!isWriteEnabled()) return GATED;
  if (!logSeq) return { ok: false, error: 'logSeq 필요' };
  const meta = await getSessionMeta(logSeq);
  if (meta == null) return { ok: false, error: '세션을 찾을 수 없음' };
  if (!ownershipVerdict(meta.CustSeq, scope).allowed) return { ok: false, forbidden: true, error: '권한이 없습니다(타 업체)' };
  const et = endTime || new Date();
  const errs = validateTimeOrder(meta.StartTime, et);
  if (errs.length) return { ok: false, error: errs.join(', ') };
  if (meta.OpenPause > 0) await run(buildPauseClose({ logSeq, pauseEnd: et }));
  const r = await run(buildEndUpdate({ logSeq, endTime: et }));
  return { ok: true, affected: r.rowsAffected ? r.rowsAffected[0] : 0 };
}

export async function updateSession(args) {
  if (!isWriteEnabled()) return GATED;
  if (!args.logSeq) return { ok: false, error: 'logSeq 필요' };
  const owner = await getRowOwner(args.logSeq);
  if (owner == null) return { ok: false, error: '세션을 찾을 수 없음' };
  if (!ownershipVerdict(owner.CustSeq, args.scope).allowed) return { ok: false, forbidden: true, error: '권한이 없습니다(타 업체)' };
  const hasUpdate = args.qty != null || args.startTime != null || args.endTime !== undefined || args.note != null;
  if (!hasUpdate) return { ok: false, error: '변경할 값이 없습니다' };
  if (args.endTime != null) {
    const effStart = args.startTime != null ? args.startTime : owner.StartTime;
    const errs = validateTimeOrder(effStart, args.endTime);
    if (errs.length) return { ok: false, error: errs.join(', ') };
  }
  const r = await run(buildUpdate(args));
  return { ok: true, affected: r.rowsAffected ? r.rowsAffected[0] : 0 };
}

export async function deleteSession({ logSeq, scope = null }) {
  if (!isWriteEnabled()) return GATED;
  if (!logSeq) return { ok: false, error: 'logSeq 필요' };
  const owner = await getRowOwner(logSeq);
  if (owner == null) return { ok: false, error: '세션을 찾을 수 없음' };
  if (!ownershipVerdict(owner.CustSeq, scope).allowed) return { ok: false, forbidden: true, error: '권한이 없습니다(타 업체)' };
  const r = await run(buildDelete({ logSeq }));
  return { ok: true, affected: r.rowsAffected ? r.rowsAffected[0] : 0 };
}

// 작업목록용 계획별 집계 (진행중=안멈춤 / 일시중단 / 완료 건수·수량). 키 = WanNo|ProcSeq|ProdPlanNo.
export async function getWorklistStats(companySeq = 1, custSeq = null) {
  const pool = await getPool();
  const req = pool.request().input('c', sql.Int, Number(companySeq));
  let where = 'w.CompanySeq=@c';
  if (custSeq != null) { req.input('cust', sql.Int, Number(custSeq)); where += ' AND w.CustSeq=@cust'; }
  const r = await req.query(`
    SELECT w.WanNo, w.ProcSeq, w.ProdPlanNo,
      SUM(CASE WHEN w.EndTime IS NULL AND op.LogSeq IS NULL THEN 1 ELSE 0 END) AS ActiveCount,
      SUM(CASE WHEN w.EndTime IS NULL AND op.LogSeq IS NULL THEN w.Qty ELSE 0 END) AS ActiveQty,
      SUM(CASE WHEN w.EndTime IS NULL AND op.LogSeq IS NOT NULL THEN 1 ELSE 0 END) AS PausedCount,
      SUM(CASE WHEN w.EndTime IS NULL AND op.LogSeq IS NOT NULL THEN w.Qty ELSE 0 END) AS PausedQty,
      SUM(CASE WHEN w.EndTime IS NOT NULL THEN 1 ELSE 0 END) AS DoneCount,
      SUM(CASE WHEN w.EndTime IS NOT NULL THEN w.Qty ELSE 0 END) AS DoneQty
    FROM EVDM_TPDOSPWorkLog w
    LEFT JOIN (SELECT DISTINCT LogSeq FROM EVDM_TPDOSPWorkLogPause WHERE PauseEnd IS NULL) op ON op.LogSeq=w.LogSeq
    WHERE ${where}
    GROUP BY w.WanNo, w.ProcSeq, w.ProdPlanNo`);
  return r.recordset;
}

// 세션이력 상세 (중단이력 + 상태 + 실작업분 포함).
export async function getSessionsDetail({ companySeq = 1, planNo, proc, custSeq = null }) {
  const sessions = await getSessions({ companySeq, planNo, proc, custSeq });
  if (!sessions.length) return [];
  const pool = await getPool();
  const req = pool.request();
  const ph = sessions.map((s, i) => { req.input('p' + i, sql.Int, Number(s.LogSeq)); return '@p' + i; });
  const pr = await req.query(`SELECT PauseSeq, LogSeq, PauseStart, PauseEnd, Reason
                              FROM EVDM_TPDOSPWorkLogPause WHERE LogSeq IN (${ph.join(',')})
                              ORDER BY PauseStart, PauseSeq`);
  const byLog = {};
  for (const p of pr.recordset) { (byLog[p.LogSeq] = byLog[p.LogSeq] || []).push(p); }
  return sessions.map((s) => {
    const pauses = byLog[s.LogSeq] || [];
    return { ...s, pauses, state: sessionState(s, pauses), actualWorkMinutes: actualWorkMinutes(s, pauses) };
  });
}

// 일시중단 (진행중 세션만). 게이트+소유권.
export async function pauseSession({ logSeq, reason = null, pauseStart, scope = null }) {
  if (!isWriteEnabled()) return GATED;
  if (!logSeq) return { ok: false, error: 'logSeq 필요' };
  const meta = await getSessionMeta(logSeq);
  if (meta == null) return { ok: false, error: '세션을 찾을 수 없음' };
  if (!ownershipVerdict(meta.CustSeq, scope).allowed) return { ok: false, forbidden: true, error: '권한이 없습니다(타 업체)' };
  if (meta.EndTime) return { ok: false, error: '완료된 세션은 중단할 수 없습니다' };
  if (meta.OpenPause > 0) return { ok: false, error: '이미 일시중단 중입니다' };
  const r = await run(buildPauseInsert({ logSeq, pauseStart: pauseStart || new Date(), reason }));
  return { ok: true, pauseSeq: r.recordset && r.recordset[0] ? r.recordset[0].PauseSeq : null };
}

// 재개 (열린 중단 있는 세션만). 게이트+소유권.
export async function resumeSession({ logSeq, pauseEnd, scope = null }) {
  if (!isWriteEnabled()) return GATED;
  if (!logSeq) return { ok: false, error: 'logSeq 필요' };
  const meta = await getSessionMeta(logSeq);
  if (meta == null) return { ok: false, error: '세션을 찾을 수 없음' };
  if (!ownershipVerdict(meta.CustSeq, scope).allowed) return { ok: false, forbidden: true, error: '권한이 없습니다(타 업체)' };
  if (meta.OpenPause === 0) return { ok: false, error: '중단 중이 아닙니다' };
  const r = await run(buildPauseClose({ logSeq, pauseEnd: pauseEnd || new Date() }));
  return { ok: true, affected: r.rowsAffected ? r.rowsAffected[0] : 0 };
}
