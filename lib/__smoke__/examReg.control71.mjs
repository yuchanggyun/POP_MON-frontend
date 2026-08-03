// 출장검사계획등록(2000061) 쓰기 통제 — **개발 DB(.71) 전용**.
//
// 왜 개발 DB인가: 1차 통제(2026-07-29)는 이원화를 끝내놓고도 `.206`에서 먼저 실행해
// 운영 테이블에 1행을 남겼다. 그것이 그 사고의 직접 원인이었다.
// 규칙(`docs/WEB-CONVERSION-WORKFLOW.md` H10): **쓰기 통제는 `.71` 선행 후 `.206`.**
//
// 절차: 기준선 스냅샷 → A(INSERT) → U(UPDATE) → D(DELETE) → NET-ZERO 대조 → 롤백 실증.
// 실패하면 어느 단계든 즉시 중단하고 잔재를 보고한다(자동 정리하지 않는다 — 사람이 봐야 한다).
import { readFileSync } from 'node:fs';

// ── .71 자격증명을 **import 전에** 주입한다 (lib/db.mjs 가 모듈 로드시 env 를 읽는다) ──
const env = {};
for (const raw of readFileSync('.env.dev71.local', 'utf8').split('\n')) {
  const l = raw.trim();
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  env[l.slice(0, i).trim()] = l.slice(i + 1).split('#')[0].trim();
}
if (!env.DB_HOST || env.DB_HOST.includes('100.206')) {
  console.error('⛔ 개발 DB 가 아니다 — 중단'); process.exit(1);
}
for (const k of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PW']) process.env[k] = env[k];
process.env.SCM_EXAM_WRITE_ENABLED = 'true';

const sql = (await import('mssql')).default;
const { getPool } = await import('../db.mjs');
const { queryExamCandidates, buildExamSaveRow, saveExamReg, isExamWriteEnabled,
  EXAM_WRITE_CHAINS } = await import('../scm/examReg.mjs');
const { execWriteChainCfg } = await import('../ksXmlWrite.mjs');

const pool = await getPool();
const q = async (s) => (await pool.request().query(s)).recordset;
const here = (await q('SELECT @@SERVERNAME s, DB_NAME() d, SUSER_SNAME() u'))[0];
if (here.s !== 'ERP-DEV') { console.error('⛔ ERP-DEV 가 아니다:', here); process.exit(1); }
console.log('통제 대상:', here, '\n');

if (!isExamWriteEnabled()) {
  console.error('⛔ 게이트가 닫혀 있다. 통제를 위해 `EXAM_WRITE_VERIFIED` 를 임시로 true 로 두고 실행할 것.');
  console.error('   (통제 종료 후 반드시 false 로 되돌린다 — 열린 채 커밋하지 마라.)');
  process.exit(1);
}

const snap = async () => ({
  reg: (await q('SELECT COUNT(*) n FROM dbo.evdm_TPDTDYexamReg'))[0].n,
  log: (await q('SELECT COUNT(*) n FROM dbo.evdm_TPDTDYexamRegLog'))[0].n,
  res: (await q('SELECT COUNT(*) n FROM dbo.evdm_TPDTDYexamRegResult'))[0].n,
  rows: await q('SELECT * FROM dbo.evdm_TPDTDYexamReg ORDER BY ExamSeq, ExamSerl'),
});
const fail = (msg, extra) => { console.error(`\n⛔ 통제 실패 — ${msg}`, extra ?? ''); process.exit(2); };

// ── 0. 기준선 ─────────────────────────────────────────────────────────────
const base = await snap();
console.log(`[0] 기준선  Reg=${base.reg} / Log=${base.log} / Result=${base.res}`);
const baseKeys = JSON.stringify(base.rows.map((r) => [r.ExamSeq, r.ExamSerl, r.Seq]));

// ── 1. 후보 조회 (.71 데이터는 2014년 이하) ────────────────────────────────
const session = { companySeq: 1, userSeq: 294, custSeq: 0 };
const scope = { custSeq: 0, forced: false };
const cands = await queryExamCandidates(pool, session,
  { dateFr: '20110101', dateTo: '20141231' }, scope);
console.log(`[1] 후보 ${cands.length}건`);
if (!cands.length) fail('후보 0건 — 통제가 공허해진다. 조회 조건을 바꿔라.');
const picked = cands.find((r) => Number(r.Seq) > 0 && Number(r.CustSeq) > 0 && Number(r.ItemSeq) > 0 && r.PONo);
if (!picked) fail('키 4필드가 모두 채워진 후보가 없다');
console.log(`    선택: Seq=${picked.Seq} PONo=${picked.PONo} CustSeq=${picked.CustSeq} ItemSeq=${picked.ItemSeq}`);

const MARK = 'SCM웹 .71 통제';
// ── 2. A (INSERT) ─────────────────────────────────────────────────────────
const rowA = buildExamSaveRow(picked, { resDate: '20141201', reqDate: '20141115', examNote: MARK, remark: MARK });
await saveExamReg(pool, session, rowA);
const afterA = await snap();
console.log(`[2] A(INSERT) → Reg=${afterA.reg} (기준 ${base.reg})  Log=${afterA.log}`);
if (afterA.reg !== base.reg + 1) fail(`INSERT 후 행수가 +1 이 아니다`, afterA.reg);
const mine = afterA.rows.find((r) => r.ExamNote === MARK);
if (!mine) fail('삽입행을 찾지 못했다 — 조용한 0행 의심(blockName/봉투 확인)');
console.log(`    삽입행: ExamSeq=${mine.ExamSeq} ExamSerl=${mine.ExamSerl} ResDate=${mine.ResDate} ReqDate=${mine.ReqDate}`);
if (String(mine.ResDate).trim() !== '20141201') fail('ResDate 가 전달되지 않았다', mine.ResDate);

// ── 3. U (UPDATE) ─────────────────────────────────────────────────────────
const rowU = { ...rowA, WorkingTag: 'U', ExamSeq: mine.ExamSeq, ExamSerl: mine.ExamSerl,
  ResDate: '20141215', ExamNote: `${MARK} U` };
await saveExamReg(pool, session, rowU);
const afterU = await snap();
const upd = afterU.rows.find((r) => r.ExamSeq === mine.ExamSeq && r.ExamSerl === mine.ExamSerl);
console.log(`[3] U(UPDATE) → Reg=${afterU.reg}  ResDate=${upd?.ResDate} ExamNote=${upd?.ExamNote}`);
if (afterU.reg !== afterA.reg) fail('UPDATE 가 행수를 바꿨다', afterU.reg);
if (String(upd?.ResDate).trim() !== '20141215') fail('UPDATE 가 반영되지 않았다 — 조용한 무동작 의심', upd?.ResDate);

// ── 4. D (DELETE) → NET-ZERO ──────────────────────────────────────────────
const rowD = { ...rowU, WorkingTag: 'D' };
await saveExamReg(pool, session, rowD);
const afterD = await snap();
console.log(`[4] D(DELETE) → Reg=${afterD.reg} (기준 ${base.reg})  Log=${afterD.log}`);
if (afterD.reg !== base.reg) fail('NET-ZERO 실패 — 잔재가 남았다', afterD.rows);
if (JSON.stringify(afterD.rows.map((r) => [r.ExamSeq, r.ExamSerl, r.Seq])) !== baseKeys) {
  fail('행수는 같으나 기존 행이 변경됐다', afterD.rows);
}
console.log(`    ✅ NET-ZERO 성립. 기존 행 불변. Log 증가 ${afterD.log - base.log}행(감사로그는 append-only — 설계상 정상)`);

// ── 5. 롤백 실증 — 일부러 Save 에서 실패시켜 잔재가 남는지 본다 ─────────────
// 1차 통제에서 "실패했는데 잔재가 남은" 그 상황을 이 체인으로 재현 시도한다.
console.log('\n[5] 롤백 실증 (의도적 실패 주입)');
const preR = await snap();
const bad = { ...rowA, ExamNote: null, Remark: null }; // NOT NULL 위반 유도
let threw = null, rbFlag;
try {
  await execWriteChainCfg(pool, EXAM_WRITE_CHAINS, 'save', [bad], 294,
    { gateFn: () => true, gateLabel: 'CONTROL', logTag: 'scm-exam-control' });
} catch (e) {
  threw = String(e?.message ?? e).slice(0, 120);
  rbFlag = e?.rollbackFailed;
}
const postR = await snap();
console.log(`    예외: ${threw ?? '(없음 — 실패 주입이 통하지 않았다)'}`);
console.log(`    rollbackFailed 플래그: ${rbFlag === undefined ? '(미설정)' : rbFlag}`);
console.log(`    행수: ${preR.reg} → ${postR.reg}  ${postR.reg === preR.reg ? '✅ 잔재 없음' : '🔴 잔재 발생'}`);
if (postR.reg !== preR.reg) fail('롤백 실패 — 잔재 발생. 수동 확인 필요', postR.rows);
if (!threw) console.log('    ⚠ 실패가 주입되지 않아 롤백 경로는 미검증이다 (통제 판정에서 제외할 것)');

console.log('\n🏁 .71 통제 전 단계 통과.');
await pool.close?.();
await sql.close?.();
