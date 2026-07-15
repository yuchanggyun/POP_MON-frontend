// OSP 세션 상태·실작업시간·중단구간 SQL (순수). ERP 무접촉.
export const PAUSE_REASONS = ['점심', '휴식', '타작업', '퇴근', '기타'];

export function sessionState(session, pauses) {
  if (session && session.EndTime) return 'done';
  const open = (pauses || []).some((p) => !p.PauseEnd);
  return open ? 'paused' : 'active';
}

export function actualWorkMinutes(session, pauses, now = new Date()) {
  if (!session || !session.StartTime) return null;
  const start = new Date(session.StartTime).getTime();
  const end = session.EndTime ? new Date(session.EndTime).getTime() : new Date(now).getTime();
  let gross = end - start;
  let paused = 0;
  for (const p of pauses || []) {
    if (!p.PauseStart) continue;
    const ps = new Date(p.PauseStart).getTime();
    const pe = p.PauseEnd ? new Date(p.PauseEnd).getTime() : new Date(now).getTime();
    if (pe > ps) paused += pe - ps;
  }
  return Math.max(0, Math.round((gross - paused) / 60000));
}

export function buildPauseInsert({ companySeq = 1, logSeq, pauseStart, reason = null }) {
  return {
    text: `INSERT INTO EVDM_TPDOSPWorkLogPause (CompanySeq, LogSeq, PauseStart, PauseEnd, Reason, RegDate)
           OUTPUT INSERTED.PauseSeq
           VALUES (@CompanySeq, @LogSeq, @PauseStart, NULL, @Reason, GETDATE())`,
    inputs: [
      { name: 'CompanySeq', type: 'Int', value: Number(companySeq) },
      { name: 'LogSeq', type: 'Int', value: Number(logSeq) },
      { name: 'PauseStart', type: 'DateTime', value: new Date(pauseStart) },
      { name: 'Reason', type: 'NVarChar', value: reason },
    ],
  };
}

export function buildPauseClose({ logSeq, pauseEnd }) {
  return {
    text: `UPDATE EVDM_TPDOSPWorkLogPause SET PauseEnd=@PauseEnd WHERE LogSeq=@LogSeq AND PauseEnd IS NULL`,
    inputs: [
      { name: 'PauseEnd', type: 'DateTime', value: new Date(pauseEnd) },
      { name: 'LogSeq', type: 'Int', value: Number(logSeq) },
    ],
  };
}
