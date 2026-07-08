import { getPool } from '../db.mjs';

export function validateNewPassword(pw, policy) {
  const s = typeof pw === 'string' ? pw : '';
  const min = policy?.pwdMinLen || 0;
  if (min > 0 && s.length < min) return { ok: false, reason: 'MIN_LEN' };
  // PwdMixed: 4자리 플래그. 자리별 요구 클래스 순서 = [대문자, 소문자, 숫자, 특수].
  // '0'/빈값 = 무요구. 각 '1' 자리의 클래스가 비번에 있어야 함. (순서 가정 — 데스크톱 대조 전 write 게이트 OFF)
  const flags = String(policy?.pwdMixed ?? '').trim();
  if (flags && /[1-9]/.test(flags)) {
    const tests = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/]; // upper, lower, digit, special
    for (let i = 0; i < Math.min(flags.length, 4); i++) {
      if (flags[i] === '1' && !tests[i].test(s)) return { ok: false, reason: 'MIXED' };
    }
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
