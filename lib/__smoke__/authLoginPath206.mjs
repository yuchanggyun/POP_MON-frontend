// 실제 로그인 경로(`fetchUser`) 검증 — **운영 `.206` 조회 전용**.
//
// 왜 이게 따로 필요한가: dev-login 은 `fetchContractStatus` 를 직접 부르므로 `fetchUser` 를 타지 않는다.
// 계약 만료 필터는 `fetchUser` 안에서 세션 custSeq 를 정하는 지점에 있으므로, 그 지점을 직접 봐야 한다.
//
// 어떻게 password 없이 보나: `authenticate` 는 **인증 실패여도 user 를 돌려준다**
// (호출부가 실패 카운터를 갱신해야 하므로). 그리고 `authenticate` 자체는 아무것도 쓰지 않는다.
// → 일부러 틀린 비밀번호로 호출해 `user.custSeq` 만 확인한다. 세션은 발급되지 않는다.
import { readFileSync } from 'node:fs';

const env = {};
for (const raw of readFileSync('.env.local', 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  env[l.slice(0, i).trim()] = l.slice(i + 1).split('#')[0].trim();
}
if (!env.DB_HOST?.includes('100.206')) { console.error('⛔ 운영(.206) 이 아니다:', env.DB_HOST); process.exit(1); }
for (const k of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PW']) process.env[k] = env[k];

const { authenticate } = await import('../erp/auth.mjs');
const { CUST_SEQ_CONTRACT_EXPIRED } = await import('../erp/authCust.mjs');

let bad = 0;
const chk = (ok, msg, extra) => { console.log(`  ${ok ? '✅' : '🔴'} ${msg}`, extra ?? ''); if (!ok) bad++; };
const WRONG = '__not-a-real-password__';

// [userId, 기대 custSeq, 설명]
const CASES = [
  ['S023862', 23862, '외주계약형 협력사 — 유효 계약'],
  ['S051442', 51442, '외주계약형 협력사 — 유효 계약'],
  ['S62206', 62206, '외주계약형 협력사 — 유효 계약'],
  ['s123456', 50886, '직결형(_TCAUser.CustSeq≠0) — 계약과 무관'],
  ['SCMTestID', 0, '사내(계약 이력 없음) — 0 유지'],
  ['master', 0, '사내 관리자 — 0 유지'],
  ['220119001', CUST_SEQ_CONTRACT_EXPIRED, '★만료 협력사 — 0(사내)이 아니라 센티널'],
];

console.log('측정: ERP-DB-MAIN / EVDM · READ-ONLY (authenticate 는 쓰기 없음, 세션 미발급)\n');
for (const [userId, expect, note] of CASES) {
  const r = await authenticate({ companySeq: 1, userId, password: WRONG });
  if (!r.user) { chk(false, `${userId} — 사용자 조회 실패`, note); continue; }
  chk(r.user.custSeq === expect,
    `${userId.padEnd(11)} custSeq=${String(r.user.custSeq).padStart(6)} (기대 ${expect}) — ${note}`);
  chk(r.ok === false, `${userId.padEnd(11)} 인증은 실패로 유지(틀린 비밀번호) — 세션 발급 없음`);
}

console.log(`\n${bad === 0 ? '🏁 전 항목 통과 — 로그인 경로에서 만료 필터가 의도대로 작동' : `🔴 ${bad}건 실패`}`);
process.exit(bad === 0 ? 0 : 1);
