// [.206 통제 1건] 출장검사계획등록 — 생성(A) → 검증 → 삭제(D) → NET-ZERO 확인.
// 커밋 대상 아님(lib/__smoke__ 관행). 웹과 **동일 코드경로**(examReg.mjs)를 타야 통제가 의미 있다.
//
// 실행: cd frontend && node lib/__smoke__/examReg.control.mjs
// 전제: lib/scm/examReg.mjs 의 EXAM_WRITE_VERIFIED 가 true (통제 중 일시 flip, 완료 후 원복)
process.env.SCM_EXAM_WRITE_ENABLED = 'true';

const { getPool } = await import('../db.mjs');
const { buildExamSaveRow, saveExamReg, isExamWriteEnabled, EXAM_WRITE_CHAINS } =
  await import('../scm/examReg.mjs');
const { execWriteChainCfg } = await import('../ksXmlWrite.mjs');

const TARGET = { Seq: 2630440, PONo: '202607290019', CustSeq: 71235, ItemSeq: 430737 };
const FORM = { resDate: '20260805', reqDate: '20260729', examNote: 'SCM웹 통제검증', remark: '통제 후 삭제 예정' };
const SESSION = { companySeq: 1, userSeq: 294 };

const pool = await getPool();
const q = async (sql) => (await pool.request().query(sql)).recordset;

const count = async () => (await q('SELECT COUNT(*) n FROM dbo.evdm_TPDTDYexamReg'))[0].n;
const dump = async () => q(`SELECT ExamSeq, ExamSerl, Seq, PONo, CustSeq, ItemSeq, ResDate, ReqDate,
  ExamNote, Remark, LastUserSeq, LastDateTime FROM dbo.evdm_TPDTDYexamReg`);

const srv = (await q('SELECT @@SERVERNAME s, DB_NAME() d, SUSER_SNAME() u'))[0];
console.log(`대상: ${srv.s} / ${srv.d} / ${srv.u}`);
console.log(`게이트: isExamWriteEnabled=${isExamWriteEnabled()}`);
if (!isExamWriteEnabled()) { console.error('게이트가 닫혀 있습니다 — 상수 flip 필요. 중단.'); process.exit(1); }

const before = await count();
console.log(`\n[0] 실행 전 행수 = ${before}`);
if (before !== 0) { console.error('기준선이 0행이 아닙니다 — 중단(예상 밖 상태).'); process.exit(1); }

// ── ① 생성 (A)
const row = buildExamSaveRow(TARGET, FORM);
console.log('\n[1] 생성 실행 …', JSON.stringify(row));
const res = await saveExamReg(pool, SESSION, row);
console.log(`    ok=${res.ok} rows=${res.rows?.length}`);
if (!res.ok) { console.error('저장 거부:', JSON.stringify(res.rows?.[0])); process.exit(1); }

const after = await count();
const inserted = await dump();
console.log(`\n[2] 생성 후 행수 = ${after} (delta ${after - before})`);
console.log('    삽입행:', JSON.stringify(inserted[0]));

// 계약 검증 — 채번은 Check SP가, 수주 4필드는 선택 행 그대로, 서버 주입 3필드
const r0 = inserted[0] || {};
const checks = [
  ['ExamSeq 채번(>0)', Number(r0.ExamSeq) > 0],
  ['ExamSerl 채번(>0)', Number(r0.ExamSerl) > 0],
  ['Seq 일치', Number(r0.Seq) === TARGET.Seq],
  ['PONo 일치', String(r0.PONo).trim() === TARGET.PONo],
  ['CustSeq 일치', Number(r0.CustSeq) === TARGET.CustSeq],
  ['ItemSeq 일치', Number(r0.ItemSeq) === TARGET.ItemSeq],
  ['ResDate 일치', String(r0.ResDate).trim() === FORM.resDate],
  ['LastUserSeq=세션', Number(r0.LastUserSeq) === SESSION.userSeq],
];
console.log('\n[3] 계약 검증');
let allOk = true;
for (const [label, ok] of checks) { if (!ok) allOk = false; console.log(`    ${ok ? 'OK ' : '** '}${label}`); }

// ── ② 삭제 (D) — 원복은 SP 자체가 제공한다
console.log('\n[4] 삭제(WorkingTag=D) 실행 …');
const delRow = {
  WorkingTag: 'D',
  ExamSeq: Number(r0.ExamSeq), ExamSerl: Number(r0.ExamSerl),
  Seq: Number(r0.Seq), PONo: String(r0.PONo).trim(),
  CustSeq: Number(r0.CustSeq), ItemSeq: Number(r0.ItemSeq),
  ResDate: String(r0.ResDate).trim(), ReqDate: String(r0.ReqDate ?? '').trim(),
  ExamNote: String(r0.ExamNote ?? ''), Remark: String(r0.Remark ?? ''),
};
const del = await execWriteChainCfg(pool, EXAM_WRITE_CHAINS, 'save', [delRow], SESSION.userSeq,
  { gateFn: isExamWriteEnabled, gateLabel: 'SCM_EXAM_WRITE_ENABLED', logTag: 'scm-exam-control' });
console.log(`    ok=${del.ok}`);

const final = await count();
console.log(`\n[5] 삭제 후 행수 = ${final}`);
const netZero = final === before;
console.log(`\n=== 통제 판정: ${allOk && after === before + 1 && netZero ? 'PASS — 생성·계약·NET-ZERO 전부 확인' : 'FAIL'} ===`);
if (!netZero) console.error('★잔재가 남았습니다 — 수동 정리 필요:', JSON.stringify(await dump()));
process.exit(allOk && netZero ? 0 : 1);
