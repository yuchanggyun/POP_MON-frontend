// 외주공정 작업 시작/종료 로그 — 순수 로직 + DB 함수. ERP 무접촉(우리 소유 테이블만).
import { getPool, sql } from './db.mjs';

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

export function buildStartInsert({ companySeq = 1, planNo, wanNo = null, wanItemSeq = null, proc, qty, startTime, note = null, regUser = 'WEB' }) {
  return {
    text: `INSERT INTO EVDM_TPDOSPWorkLog
             (CompanySeq, ProdPlanNo, WanNo, WanItemSeq, ProcSeq, Qty, StartTime, EndTime, Note, RegUser, RegDate)
           OUTPUT INSERTED.LogSeq
           VALUES (@CompanySeq, @ProdPlanNo, @WanNo, @WanItemSeq, @ProcSeq, @Qty, @StartTime, NULL, @Note, @RegUser, GETDATE())`,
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
  return { text: `DELETE FROM EVDM_TPDOSPWorkLog WHERE LogSeq=@LogSeq`, inputs: [{ name: 'LogSeq', type: 'Int', value: Number(logSeq) }] };
}
