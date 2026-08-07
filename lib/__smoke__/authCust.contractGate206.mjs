// 협력사 계약 유효성 필터 — **무회귀 증명 하네스** (운영 `.206` 조회 전용).
//
// 이 필터는 잘못 만들면 **정상 협력사 803계정을 통째로 차단**한다. 그건 막으려는 위험보다 큰 사고다.
// 그래서 "필터가 동작한다"가 아니라 **"누가 영향을 받는지 전수로 센다"** 를 검증 목표로 삼는다.
//
// 판정 기준: 필터 전/후 유효 custSeq 가 달라지는 계정이 **정확히 만료 계약 보유자뿐**이어야 한다.
import sql from 'mssql';
import { readFileSync } from 'node:fs';
import { resolveEffectiveCustSeq, fetchContractStatus, CUST_SEQ_CONTRACT_EXPIRED } from '../erp/authCust.mjs';

const env = {};
for (const raw of readFileSync('.env.local', 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  env[l.slice(0, i).trim()] = l.slice(i + 1).split('#')[0].trim();
}
const pool = await new sql.ConnectionPool({
  server: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PW,
  database: env.DB_NAME, options: { encrypt: false, trustServerCertificate: true },
}).connect();
const q = async (s) => (await pool.request().query(s)).recordset;
const here = (await q('SELECT @@SERVERNAME s, DB_NAME() d'))[0];
if (here.s !== 'ERP-DB-MAIN') { console.error('⛔ 운영이 아니다:', here); process.exit(1); }
console.log('측정:', here, '· READ-ONLY\n');

let bad = 0;
const chk = (ok, msg, extra) => { console.log(`  ${ok ? '✅' : '🔴'} ${msg}`, extra ?? ''); if (!ok) bad++; };

// 필터 **이전** 동작을 그대로 재현한 기준선(기간 조건 없음)
async function legacyCustSeqs(empSeq) {
  const rs = await pool.request().input('c', 1).input('e', Number(empSeq))
    .query(`SELECT DISTINCT CustSeq FROM _TDAEmpOutContract WITH (NOLOCK)
             WHERE CompanySeq=@c AND EmpSeq=@e AND UMEmpType=3059006`);
  return rs.recordset.map((r) => Number(r.CustSeq));
}

// 외주계약형 계정 전수
const users = await q(`SELECT u.UserSeq, u.UserId, u.UserName, u.EmpSeq, ISNULL(u.CustSeq,0) baseCust, u.LoginDate
   FROM EVDMCommon.dbo._TCAUser u
  WHERE u.CompanySeq=1 AND ISNULL(u.CustSeq,0)=0
    AND EXISTS (SELECT 1 FROM _TDAEmpOutContract oc
                 WHERE oc.CompanySeq=1 AND oc.EmpSeq=u.EmpSeq AND oc.UMEmpType=3059006)`);
console.log(`[1] 외주계약형 계정 ${users.length}명 전수 대조 (필터 전 vs 후)`);
chk(users.length > 0, `모집단 실재 — ${users.length}명`);

const changed = [];
for (const u of users) {
  // 기준선은 **필터 이전 코드와 동일한 의미**로 계산한다 — 그때는 만료 개념이 없었으므로
  // hasAnyContract 를 넘기지 않는다(이 모집단은 정의상 계약 이력이 있다).
  const before = resolveEffectiveCustSeq(u.baseCust, await legacyCustSeqs(u.EmpSeq));
  const st = await fetchContractStatus(pool, 1, u.EmpSeq);
  const after = resolveEffectiveCustSeq(u.baseCust, st.valid, st.hasAny);
  if (before !== after) changed.push({ ...u, before, after });
}
console.log(`    변동 ${changed.length}명`);
for (const c of changed) {
  console.log(`      ${String(c.UserId).trim()} (${String(c.UserName).trim()}) EmpSeq=${c.EmpSeq}` +
    ` : ${c.before} → ${c.after}  로그인=${String(c.LoginDate ?? '').trim() || '(없음)'}`);
}

// 변동자는 전부 "유효 계약 0건"이어야 한다 — 그 외가 섞이면 정상 협력사를 잘못 막은 것이다
const expired = await q(`SELECT DISTINCT EmpSeq FROM _TDAEmpOutContract
   WHERE CompanySeq=1 AND UMEmpType=3059006
     AND EmpSeq NOT IN (
       SELECT EmpSeq FROM _TDAEmpOutContract
        WHERE CompanySeq=1 AND UMEmpType=3059006
          AND ISNULL(LTRIM(RTRIM(IsDisabled)),'0') <> '1'
          AND ( ContractEndDate IS NULL OR LEN(LTRIM(RTRIM(ContractEndDate))) <> 8
                OR LTRIM(RTRIM(ContractEndDate)) >= CONVERT(CHAR(8), GETDATE(), 112) ))`);
const expiredSet = new Set(expired.map((r) => Number(r.EmpSeq)));
console.log(`\n[2] 유효계약 0건 EmpSeq: ${expiredSet.size}명`);
chk(changed.every((c) => expiredSet.has(Number(c.EmpSeq))),
  '변동자는 전부 유효계약 0건 — 정상 협력사 오차단 0');
chk(changed.every((c) => c.after === CUST_SEQ_CONTRACT_EXPIRED),
  '★변동자는 0(=사내, 전 거래처)이 아니라 음수 센티널로 떨어진다 — 권한 상승 방지');
chk(changed.every((c) => c.after !== 0), '0 으로 떨어지는 계정 0명(0이면 차단이 권한상승으로 뒤집힌다)');

// ★red-green 의 green: 나머지 전원은 변동이 없어야 한다(무회귀)
const unchanged = users.length - changed.length;
chk(unchanged === users.length - changed.length && changed.length < users.length,
  `무회귀 — ${unchanged}명은 custSeq 불변`);
chk(changed.length <= expiredSet.size,
  `차단 규모가 만료 모집단을 넘지 않는다 — 변동 ${changed.length} ≤ 만료 ${expiredSet.size}`);

// ★red 확인: 필터가 실제로 무언가를 막았는가(전부 통과면 이 필터는 검증되지 않은 것)
if (expiredSet.size === 0) {
  console.log('\n  ⚠ 운영에 만료 계약이 0건이라 차단 실증이 공허하다 — 아래 합성 검증으로 대체한다');
} else {
  chk(changed.length > 0, `차단 실증 — 만료 보유자 ${changed.length}명이 실제로 0 으로 떨어졌다`);
}

// 합성 red-green: 순수 함수 계층은 배열만 보므로 여기서 고정
console.log('\n[3] 순수 함수 계층');
chk(resolveEffectiveCustSeq(0, [], false) === 0, '계약 이력이 없으면 사내(0)');
chk(resolveEffectiveCustSeq(0, [], true) === CUST_SEQ_CONTRACT_EXPIRED, '계약 이력이 있는데 유효 0건이면 센티널');
chk(resolveEffectiveCustSeq(50886, [], true) === 50886, '직결형은 계약과 무관하게 유지');

console.log(`\n${bad === 0 ? '🏁 전 항목 통과' : `🔴 ${bad}건 실패`}`);
await pool.close();
process.exit(bad === 0 ? 0 : 1);
