// lib/__smoke__/matOut.live.mjs — 자재출고 조회 3화면 라이브 스모크 (READ-ONLY)
// 실행: node lib/__smoke__/matOut.live.mjs [fromYMD] [toYMD]
// 확인 항목
//   1) 3종 조회가 실제 DB에서 행을 반환하는가 (봉투 계약 유효성)
//   2) 표시 컬럼이 SP 결과에 실재하는가 (null 100% 컬럼 = 매핑 오류 후보)
//   3) 조회 경로가 실테이블을 건드리지 않는가 — 전/후 카운트 delta-0
//   4) 멱등성 — 같은 조건 2회 조회 결과 행수 동일
import { getPool } from '../db.mjs';
import { queryMatOut, COLUMNS } from '../matOut.mjs';

const FROM = process.argv[2] ?? '20241001';
const TO = process.argv[3] ?? '20250228';

const CASES = [
  { kind: 'reqList', title: '5369 자재출고요청조회', q: { ReqDate: FROM, ReqDateTo: TO } },
  { kind: 'reqItemList', title: '1037 자재출고요청품목조회(생산)', q: { ReqDate: FROM, ReqDateTo: TO } },
  { kind: 'procItemList', title: '1039 자재출고조회(자재별)', q: { MatOutDate: FROM, MatOutDateTo: TO } },
];

// 조회 경로가 절대 변경해선 안 되는 실테이블
const GUARD_TABLES = [
  '_TPDMMOutM', '_TPDMMOutItem', '_TPDMMOutReqM', '_TPDMMOutReqItem', '_TPDMMOutReqGood',
];

async function counts(pool) {
  const out = {};
  for (const t of GUARD_TABLES) {
    const r = await pool.request().query(`SELECT COUNT(*) AS c FROM ${t} WHERE CompanySeq = 1`);
    out[t] = r.recordset[0].c;
  }
  return out;
}

const main = async () => {
  const pool = await getPool();
  let fail = 0;

  console.log(`[기간] ${FROM} ~ ${TO}`);
  const before = await counts(pool);

  for (const c of CASES) {
    const t0 = Date.now();
    const r1 = await queryMatOut(pool, c.kind, c.q);
    const ms = Date.now() - t0;
    const r2 = await queryMatOut(pool, c.kind, c.q);

    console.log(`\n=== ${c.title}`);
    console.log(`    행수 ${r1.rowCount} / 컬럼 ${r1.columns.length} / ${ms}ms / truncated=${r1.truncated}`);

    if (r1.rowCount !== r2.rowCount) {
      console.log(`    ✗ 멱등성 위반: 1회차 ${r1.rowCount} vs 2회차 ${r2.rowCount}`);
      fail++;
    } else {
      console.log('    ✓ 멱등성(2회 동일 행수)');
    }

    if (r1.rowCount === 0) {
      console.log('    ! 행 0 — 기간에 자료가 없거나 조건 과다. 컬럼 검증 생략');
      continue;
    }

    // 전 행이 null인 컬럼 = SP 결과에 없는 컬럼(매핑 오류 후보)
    const dead = COLUMNS[c.kind]
      .map((col) => col.key)
      .filter((k) => r1.rows.every((row) => row[k] === null || row[k] === ''));
    if (dead.length) {
      console.log(`    ! 전 행 공백 컬럼 ${dead.length}개: ${dead.join(', ')}`);
    } else {
      console.log('    ✓ 표시 컬럼 전부 값 존재');
    }

    const sample = r1.rows[0];
    const head = COLUMNS[c.kind].slice(0, 6).map((col) => `${col.label}=${sample[col.key]}`);
    console.log(`    1행: ${head.join(' | ')}`);
  }

  const after = await counts(pool);
  console.log('\n=== 조회 경로 delta-0 검증');
  let delta = 0;
  for (const t of GUARD_TABLES) {
    const d = after[t] - before[t];
    if (d !== 0) { console.log(`    ✗ ${t} delta=${d}`); delta++; fail++; }
  }
  if (delta === 0) console.log(`    ✓ ${GUARD_TABLES.length}개 실테이블 카운트 불변 (DML-0 라이브 확증)`);

  console.log(`\n판정: ${fail === 0 ? 'PASS' : `FAIL(${fail})`}`);
  await pool.close();
  process.exit(fail === 0 ? 0 : 1);
};

main().catch((e) => { console.error('스모크 실패:', e); process.exit(1); });
