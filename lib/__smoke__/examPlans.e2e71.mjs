// 화면#4 /scm/exam-plans 끝-끝 검증 — **:3013 (개발 .71)** 대상.
// `.71` 대상 테이블에 실데이터 1행이 있어 "0행끼리 비교" 공허함을 피한다.
// 사내 세션 = 원본 SP 결과와 동수, 협력사 세션 = 자기 거래처만(타사 유출 0) 이 확인 목표.
import sql from 'mssql';
import { readFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:3013';
const env = {};
for (const raw of readFileSync('.env.dev71.local', 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  env[l.slice(0, i).trim()] = l.slice(i + 1).split('#')[0].trim();
}
if (env.DB_HOST.includes('100.206')) { console.error('운영 DB — 중단'); process.exit(1); }

// ── 1) 원본 SP 를 독립 봉투로 직접 실행 (웹과 다른 경로여야 비교가 성립한다) ──
const pool = await new sql.ConnectionPool({
  server: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PW,
  database: env.DB_NAME, options: { encrypt: false, trustServerCertificate: true },
}).connect();
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function runSp(f) {
  const r = pool.request();
  r.input('xmlDocument', sql.NVarChar(sql.MAX),
    `<ROOT><DataBlock1>${Object.entries(f).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('')}</DataBlock1></ROOT>`);
  r.input('xmlFlags', sql.Int, 2);
  r.input('ServiceSeq', sql.Int, 2000089);
  r.input('CompanySeq', sql.Int, 1);
  r.input('UserSeq', sql.Int, 294);
  r.input('PgmSeq', sql.Int, 2002641);
  return (await r.execute('evdm_SPDTDYexamPlanRegListQuery')).recordset ?? [];
}

// ── 2) 웹 API (dev-login 세션) ──
async function login(userId) {
  const r = await fetch(`${BASE}/api/erp/auth/dev-login?userId=${encodeURIComponent(userId)}`, { redirect: 'manual' });
  const c = r.headers.getSetCookie?.() ?? [];
  if (!c.length) throw new Error(`dev-login 실패(${userId}): HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
  return c.map((s) => s.split(';')[0]).join('; ');
}
async function api(cookie, qs) {
  const r = await fetch(`${BASE}/api/scm/exam-plans/list?${qs}`, { headers: { cookie } });
  const j = await r.json();
  if (!r.ok) throw new Error(`API ${r.status}: ${j.error}`);
  return j;
}

const RANGE = { ResDateFr: '20140101', ResDateTo: '20141231', ItemNo: '', ItemName: '' };
const QS = 'dateFr=20140101&dateTo=20141231';
let bad = 0;
const chk = (ok, msg, extra) => { console.log(`  ${ok ? '✅' : '🔴'} ${msg}`, extra ?? ''); if (!ok) bad++; };

console.log(`대상: ${BASE} (개발 .71)\n`);
const spRows = await runSp(RANGE);
console.log(`[원본 SP 직접] ${spRows.length}행 — 거래처 ${[...new Set(spRows.map((r) => r.CustSeq))].join(',')}`);

console.log('\n[사내 세션 SCMTestID]');
const inHouse = await api(await login('SCMTestID'), QS);
chk(inHouse.total === spRows.length, `건수 일치 — 웹 ${inHouse.total} vs SP ${spRows.length}`);
chk(inHouse.scope.forced === false, `사내는 forced=false`, inHouse.scope);
if (inHouse.rows.length && spRows.length) {
  const k = (r) => `${r.ExamSeq}-${r.ExamSerl}`;
  chk(JSON.stringify(inHouse.rows.map(k)) === JSON.stringify(spRows.map(k)),
    'SP ORDER BY(ExamSeq,ExamSerl) 순서 보존');
  chk(Object.keys(inHouse.rows[0]).length === 15, `출력 15컬럼`, Object.keys(inHouse.rows[0]).length);
}

// ── 3) 협력사 스코핑 red-green — 데이터를 가진 거래처 vs 갖지 않은 거래처 ──
const owner = spRows[0]?.CustSeq;
console.log(`\n[협력사 스코핑] 데이터 보유 거래처 = ${owner}`);
// S051442 = 제이엘테크(51442) — **데이터를 실제로 소유한 협력사**. 양성 케이스가 여기서 나온다.
const partners = [];
for (const uid of ['S051442', 'S023862', 'S050834', 'S62206']) {
  try { partners.push([uid, await login(uid)]); } catch (e) { console.log(`  (건너뜀 ${uid}: ${e.message.slice(0, 60)})`); }
}
for (const [uid, cookie] of partners) {
  const j = await api(cookie, QS);
  const others = j.rows.filter((r) => Number(r.CustSeq) !== j.scope.custSeq);
  chk(j.scope.forced === true, `${uid} forced=true (custSeq=${j.scope.custSeq})`);
  chk(others.length === 0, `${uid} 타사 유출 0건 — 반환 ${j.total}행`);
  const expected = spRows.filter((r) => Number(r.CustSeq) === j.scope.custSeq).length;
  chk(j.total === expected, `${uid} 자사 건수 일치 — 웹 ${j.total} vs SP필터 ${expected}`);
  if (Number(owner) === j.scope.custSeq) {
    // ★양성 케이스 — 자기 데이터는 **보여야** 한다. 이게 없으면 "전부 0행이라 안전"이라는 착시가 된다.
    chk(j.total > 0, `${uid} 는 소유 거래처이므로 자기 행이 보인다 — ${j.total}행`);
  } else if (spRows.length) {
    chk(j.total === 0, `${uid} 는 데이터 보유 거래처(${owner})가 아니므로 0행 — 차단 실증`);
  }
}
// 차단이 공허하지 않음을 명시: 원본에 실제로 행이 있는데 걸러진 것인가?
chk(spRows.length > 0, `red-green 유의미성 — 원본 SP 에 ${spRows.length}행 실재(0행끼리 비교 아님)`);

console.log(`\n${bad === 0 ? '🏁 전 항목 통과' : `🔴 ${bad}건 실패`}`);
await pool.close();
process.exit(bad === 0 ? 0 : 1);
