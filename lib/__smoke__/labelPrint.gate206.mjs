// 라벨출력 동등성·스코핑 게이트 — **운영(.206) 조회 전용**.
//
// 왜 `.206` 인가: `.71` 은 이 화면의 SP 본문 해시가 **다르다**
//   (…LabelPrintQuery .71 bc4601bd89de vs .206 6d1bfe45b658 / …LabelPrint 2f9451bc1454 vs 903f9356798f)
//   → 개발 DB 검증은 계약 대표성이 없다. 조회 SP 2종은 DML-0 감사·가드(exit 0)를 통과했으므로
//   운영에서 EXEC 하는 것이 규정 경로다(R8 화이트리스트).
//
// 왜 HTTP 가 아니라 lib 직접 호출인가: 소유 선검증을 **여러 거래처 관점**에서 봐야 하는데
//   dev-login allowlist 에 계정을 늘리지 않고도 scope 객체를 직접 만들면 검증이 된다.
import sql from 'mssql';
import { readFileSync } from 'node:fs';
import {
  resolveDealOwnership, checkDealScope, queryLabelRows, buildPrintRows, expandLabels,
  buildLabelQueryFields, INOUT_TYPE_DEAL_SCM,
} from '../scm/labelPrint.mjs';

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
const session = { companySeq: 1, userSeq: 294 };

// ── 원본 SP 를 독립 봉투로 직접 실행(웹과 다른 경로여야 비교가 성립) ──
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function rawQuery(seq) {
  const r = pool.request();
  const f = { InOutType: INOUT_TYPE_DEAL_SCM, InOutSeq: seq, BizUnit: 0, LocationNo: '' };
  r.input('xmlDocument', sql.NVarChar(sql.MAX),
    `<ROOT><DataBlock1>${Object.entries(f).map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join('')}</DataBlock1></ROOT>`);
  r.input('xmlFlags', sql.Int, 2);
  r.input('ServiceSeq', sql.Int, 2000259);
  r.input('CompanySeq', sql.Int, 1);
  r.input('UserSeq', sql.Int, 294);
  r.input('PgmSeq', sql.Int, 2002696);
  return (await r.execute('EVDM_SPDLabelPrintQuery')).recordset ?? [];
}

// ── 1. 동등성 (건수 + 표본행 필드값) ──
console.log('[1] 동등성 — 원본 SP 직접 vs lib');
const OWNED = [{ seq: 914, cust: 23862 }, { seq: 24382, cust: 51442 }, { seq: 252756, cust: 62206 }];
for (const { seq, cust } of OWNED) {
  const raw = await rawQuery(seq);
  const web = await queryLabelRows(pool, session, seq);
  chk(raw.length === web.length, `Seq=${seq} 건수 일치 — 원본 ${raw.length} vs 웹 ${web.length}`);
  if (raw.length && web.length) {
    const k = (r) => `${r.ItemSeq}|${r.ItemNo}|${r.InQty}`;
    chk(JSON.stringify(raw.map(k)) === JSON.stringify(web.map(k)), `Seq=${seq} 표본행 전건 일치(순서 포함)`);
    chk(Object.keys(web[0]).length === 13, `Seq=${seq} 출력 13컬럼`, Object.keys(web[0]).length);
  }
  chk(raw.length > 0, `Seq=${seq} 원본에 데이터 실재(0행 비교 아님)`);
}

// ── 2. 소유 선검증 — 양성/음성 ──
console.log('\n[2] 소유 선검증');
for (const { seq, cust } of OWNED) {
  const own = await resolveDealOwnership(pool, seq);
  chk(own !== null && own.custSeqs.includes(cust), `Seq=${seq} 소유자 ${cust} 확인 (DealNo=${own?.dealNo})`);
  chk(checkDealScope(own, { custSeq: cust }) === null, `Seq=${seq} 소유 협력사 통과 ← 양성`);
  chk(checkDealScope(own, { custSeq: 99999 }) !== null, `Seq=${seq} 타사 차단 ← 음성`);
  chk(checkDealScope(own, { custSeq: 0 }) === null, `Seq=${seq} 사내 통과`);
}
const ghost = await resolveDealOwnership(pool, 999999999);
chk(ghost === null && checkDealScope(ghost, { custSeq: 23862 }) !== null, '없는 Seq 는 차단');

// ── 3. ★★혼재 DealNo — 실데이터 red-green ──
console.log('\n[3] 혼재 DealNo 차단 (실데이터)');
const mixed = await q(`SELECT TOP 1 DealNo, MIN(Seq) seq FROM dbo.EVDM_TPUDealStatementFSCM
   WHERE CompanySeq=1 GROUP BY DealNo HAVING COUNT(DISTINCT CustSeq)>1`);
if (!mixed.length) { chk(false, '혼재 DealNo 표본을 찾지 못함 — 이 검증은 공허하다'); } else {
  const seq = mixed[0].seq;
  const own = await resolveDealOwnership(pool, seq);
  chk(own.custSeqs.length > 1, `혼재 실재 — DealNo=${own.dealNo} 거래처 ${own.custSeqs.join(',')}`);
  // 이 명세서를 실제로 일부 소유한 거래처조차 막혀야 한다
  for (const cust of own.custSeqs) {
    chk(checkDealScope(own, { custSeq: cust }) !== null,
      `일부 소유자 ${cust} 도 차단 — 통과시키면 나머지 거래처 행이 유출된다`);
  }
  const rows = await rawQuery(seq);
  chk(rows.length > 0, `차단이 공허하지 않음 — 원본은 ${rows.length}행을 반환한다`);
  chk(checkDealScope(own, { custSeq: 0 }) === null, '사내는 통과(원화면과 동일)');
}

// ── 4. 라벨 전개 ──
console.log('\n[4] 라벨 전개 (…LabelPrint)');
const rows = await queryLabelRows(pool, session, OWNED[1].seq);
const one = await expandLabels(pool, buildPrintRows(rows, {}, {}));
chk(one.length === rows.length, `기본 1장씩 — 품목 ${rows.length} → 라벨 ${one.length}`);
const three = await expandLabels(pool, buildPrintRows(rows, {}, Object.fromEntries(rows.map((_, i) => [i, 3]))));
chk(three.length === rows.length * 3, `장수 3 지정 — ${rows.length * 3} 장 기대, 실제 ${three.length}`);
if (one.length) {
  chk(one[0].PrintQty !== undefined && Number(one[0].PrintQty) === Number(rows[0].InQty),
    `PrintQty=0 이면 InQty 로 대체 (원본 L74) — ${one[0].PrintQty} vs ${rows[0].InQty}`);
  const dated = await expandLabels(pool, buildPrintRows(rows, { isPrintDate: true }, {}));
  chk(String(dated[0].PrtDate ?? '').length === 8, `isPrintDate=1 이면 출력일자 8자리`, dated[0].PrtDate);
  chk(String(one[0].PrtDate ?? '') === '', `isPrintDate=0 이면 출력일자 없음`, JSON.stringify(one[0].PrtDate));
}

console.log(`\n${bad === 0 ? '🏁 전 항목 통과' : `🔴 ${bad}건 실패`}`);
await pool.close();
process.exit(bad === 0 ? 0 : 1);
