import { getPool } from '../db.mjs';

export function validateNewPassword(pw, policy) {
  const min = policy?.pwdMinLen || 0;
  if (min > 0 && pw.length < min) return { ok: false, reason: 'MIN_LEN' };
  if (policy?.pwdMixed === '1' || policy?.pwdMixed === 1) {
    const hasAlpha = /[A-Za-z]/.test(pw); const hasDigit = /[0-9]/.test(pw);
    if (!(hasAlpha && hasDigit)) return { ok: false, reason: 'MIXED' };
  }
  return { ok: true };
}

export async function loadPolicy(companySeq) {
  const pool = await getPool();
  const rs = await pool.request().input('c', companySeq).query(
    `SELECT PwdMinLen, PwdMixed, MaxLoginFailCnt, MaxLoginFailToMin, PwdHistoryCnt, SingleLogin
       FROM _TCALoginPolicy WHERE CompanySeq=@c`);
  const r = rs.recordset[0] || {};
  return {
    pwdMinLen: r.PwdMinLen || 0,
    pwdMixed: r.PwdMixed,
    maxLoginFailCnt: r.MaxLoginFailCnt || 0,
    maxLoginFailToMin: r.MaxLoginFailToMin || 30,
    pwdHistoryCnt: r.PwdHistoryCnt || 0,
    singleLogin: r.SingleLogin,
  };
}
