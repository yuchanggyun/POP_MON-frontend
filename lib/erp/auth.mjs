import { getPool } from '../db.mjs';
import { hashPassword } from './hash.mjs';
import { resolveEffectiveCustSeq, fetchContractStatus } from './authCust.mjs';

// 영구정지 판정 코드 — 원 ERP SP `_SCAGetLogin` 160행 계약 그대로:
//   IF @wLoginStatus = 3 OR @wLoginStatus = 18004  -- 영구정지된 사용자
// 3은 레거시 값(운영 _TCAUser 실측 0건), 18004는 `_TCAMinor`(MajorSeq=18) '영구중지' 실코드(실측 817건).
// ※ 18004를 빼면 영구중지 계정 817건이 정지 검사를 통째로 통과한다. 확인 2026-07-28 ERP-DB-MAIN/EVDM.
export const SUSPENDED_LOGIN_STATUSES = Object.freeze([3, 18004]);

export function isSuspendedLoginStatus(loginStatus) {
  return SUSPENDED_LOGIN_STATUSES.includes(Number(loginStatus));
}

// 순수 판정: 잠금/정지/만료/비번
export function evaluateLogin({ user, inputHash, policy, now }) {
  if (!user) return { ok: false, reason: 'NO_USER' };
  if (isSuspendedLoginStatus(user.loginStatus)) return { ok: false, reason: 'SUSPENDED' };
  if (user.userlimitDate && /^\d{8}$/.test(user.userlimitDate)) {
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    if (user.userlimitDate < ymd) return { ok: false, reason: 'EXPIRED' };
  }
  const max = policy?.maxLoginFailCnt || 0;
  if (max > 0 && (user.loginFailCnt || 0) >= max && user.loginFailFirstTime) {
    const windowMs = (policy.maxLoginFailToMin || 30) * 60 * 1000;
    if (now - new Date(user.loginFailFirstTime) < windowMs) return { ok: false, reason: 'LOCKED' };
  }
  if (inputHash !== user.loginPwd) return { ok: false, reason: 'BAD_PASSWORD' };
  return { ok: true, reason: 'OK' };
}

async function fetchUser(companySeq, userId) {
  const pool = await getPool();
  const rs = await pool.request()
    .input('c', companySeq).input('u', userId)
    .query(`SELECT UserSeq, EmpSeq, CompanySeq, UserId, UserName, UserType,
                   LoginStatus, LoginFailCnt, LoginFailFirstTime, UserlimitDate, LoginPwd, CustSeq
              FROM _TCAUser WHERE CompanySeq=@c AND UserId=@u`);
  const r = rs.recordset[0];
  if (!r) return null;
  const base = {
    userSeq: r.UserSeq, empSeq: r.EmpSeq, companySeq: r.CompanySeq, userId: r.UserId,
    userName: r.UserName, userType: r.UserType, loginStatus: r.LoginStatus,
    loginFailCnt: r.LoginFailCnt, loginFailFirstTime: r.LoginFailFirstTime,
    userlimitDate: (r.UserlimitDate || '').trim(), loginPwd: (r.LoginPwd || '').trim(),
    custSeq: r.CustSeq == null ? 0 : Number(r.CustSeq),
  };
  // 외주계약형 유효 custSeq 해석 — 실패해도 로그인은 유지(custSeq 0 폴백, SCM API는 scope가 지킴)
  // ★계약이 만료된 협력사는 0(=사내)이 아니라 **음수 센티널**로 떨어져 조회가 거부된다(authCust.mjs).
  try {
    if (base.custSeq === 0) {
      const st = await fetchContractStatus(pool, base.companySeq, base.empSeq);
      base.custSeq = resolveEffectiveCustSeq(0, st.valid, st.hasAny);
    }
  } catch (e) {
    console.error('effective custSeq 해석 실패:', e.message);
  }
  return base;
}

export async function authenticate({ companySeq, userId, password }, policy) {
  const user = await fetchUser(companySeq, userId);
  const inputHash = hashPassword(password);
  const verdict = evaluateLogin({ user, inputHash, policy, now: new Date() });
  // user가 존재하면 성공/실패 무관하게 safe(해시 제거) 반환 → 호출부가 실패카운터 갱신에 사용.
  const safe = user ? (() => { const { loginPwd, ...rest } = user; return rest; })() : null;
  return { ok: verdict.ok, reason: verdict.reason, user: safe };
}

// 인증된 safe user(해시 제거됨) → 서명 세션 페이로드. 스코핑 필드 포함.
export function sessionPayloadFromUser(user, exp) {
  return {
    userSeq: user.userSeq, empSeq: user.empSeq, companySeq: user.companySeq,
    userName: user.userName, userType: user.userType, custSeq: user.custSeq, exp,
  };
}
