// 로그인 실패 카운터/잠금 상태 갱신 — 실서버 _TCAUser 쓰기는 ERP_AUTH_WRITE 게이트로 보호.
// evaluateLogin(auth.mjs)이 LoginFailCnt/LoginFailFirstTime + 정책으로 LOCKED를 '읽기'로 판정하고,
// 이 모듈이 실패 시 카운터를 올리고 성공 시 초기화한다(데스크톱 동작 재현).
import { getPool } from '../db.mjs';

// 순수: 다음 실패 상태 계산.
//  - 최근 실패시각이 잠금창(MaxLoginFailToMin 분) 안이면 누적 +1 (창 시작시각 유지)
//  - 창 밖이거나 첫 실패면 1로 리셋하고 창 시작시각 = now
export function nextFailState({ loginFailCnt, loginFailFirstTime, policy, now }) {
  const windowMs = (policy?.maxLoginFailToMin || 30) * 60 * 1000;
  const first = loginFailFirstTime ? new Date(loginFailFirstTime) : null;
  const within = first && (now - first) < windowMs;
  if (within) return { cnt: (loginFailCnt || 0) + 1, firstFailTime: first };
  return { cnt: 1, firstFailTime: now };
}

// 실패 기록: 게이트 OFF면 계산만 하고 쓰지 않음(gated:true).
export async function recordLoginFailure({ companySeq, userSeq, loginFailCnt, loginFailFirstTime }, policy) {
  const state = nextFailState({ loginFailCnt, loginFailFirstTime, policy, now: new Date() });
  if (process.env.ERP_AUTH_WRITE !== 'on') return { gated: true, ...state };
  const pool = await getPool();
  await pool.request()
    .input('c', companySeq).input('u', userSeq)
    .input('n', state.cnt).input('t', state.firstFailTime)
    .query('UPDATE _TCAUser SET LoginFailCnt = @n, LoginFailFirstTime = @t WHERE CompanySeq = @c AND UserSeq = @u');
  return { gated: false, ...state };
}

// 성공 기록: 실패 카운터/창 초기화. 게이트 OFF면 쓰지 않음(gated:true).
export async function recordLoginSuccess({ companySeq, userSeq }) {
  if (process.env.ERP_AUTH_WRITE !== 'on') return { gated: true };
  const pool = await getPool();
  await pool.request()
    .input('c', companySeq).input('u', userSeq)
    .query('UPDATE _TCAUser SET LoginFailCnt = 0, LoginFailFirstTime = NULL WHERE CompanySeq = @c AND UserSeq = @u');
  return { gated: false };
}
