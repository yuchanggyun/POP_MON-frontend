// READ-ONLY 회귀 테스트: 사양BOM조회_EVDM(2003268) SP 계약 + API 가드.
// 실행: node lib/__smoke__/specBomList.probe.mjs        (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//       BASE=http://localhost:3220 node lib/__smoke__/specBomList.probe.mjs
//
// 2003774 스모크에서 얻은 규율을 그대로 적용한다:
//   · 값을 출력만 하지 않는다 — 기대값과 대조하고 어긋나면 exit 1
//   · 기대값에 **상수를 쓰지 않는다.** 상수로 기대값을 만들면 상수를 어떻게 바꿔도 관계식이
//     따라 움직여 영원히 통과한다(자기참조). 계약은 **고정 리터럴**로 못박는다.
//   · 행수는 데이터 증가로 변하므로 고정값이 아니라 **불변식**으로 본다.
import { getPool } from '../db.mjs';
import { querySpecBomDetail, toDetailEnvelope, DETAIL_FIELDS, SP_NAME, QUERY_TIMEOUT_MS } from '../specBomList.mjs';
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

// 운영 실측 표본 (probe §5.3). 데이터가 늘어도 관계는 유지되어야 한다.
const BIZ = 1, SPEC_MAX = 2002055;   // 최대 규모: 276열 × 254행 / 713ms
const BIZ2 = 2, SPEC2 = 2002041;     // 108열 × 214행

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('API:', BASE);
console.log('');

// ── 1. SP 등록·봉투 계약 ────────────────────────────────────────────────────────
console.log('[1] SP 등록 및 봉투 계약');
{
  const meta = SP_WHITELIST[SP_NAME];
  check('SP 가 화이트리스트에 등록되어 있다', !!meta, SP_NAME);
  check('serviceSeq === 2002737 (고정 기대값)', meta?.serviceSeq === 2002737, String(meta?.serviceSeq));
  check("block === 'DataBlock1' (고정 기대값)", meta?.block === 'DataBlock1', String(meta?.block));
  check('pgmSeq === 2003268 (고정 기대값)', meta?.pgmSeq === 2003268, String(meta?.pgmSeq));

  const env = toDetailEnvelope({ BizUnit: BIZ, SpecSeq: SPEC_MAX });
  check('입력 필드 3개 (OPENXML WITH 실측과 동수)', DETAIL_FIELDS.length === 3, `${DETAIL_FIELDS.length}개`);
  check('입력 계약 = BizUnit/SpecSeq/ModelSeq (고정 기대값)',
    JSON.stringify(DETAIL_FIELDS) === JSON.stringify(['BizUnit', 'SpecSeq', 'ModelSeq']),
    DETAIL_FIELDS.join(','));
  check('화이트리스트 밖 키는 봉투에서 제거된다',
    !('Evil' in toDetailEnvelope({ BizUnit: BIZ, Evil: 1 })));
  check('미지정 필드는 0 으로 채워진다', env.ModelSeq === 0, String(env.ModelSeq));
}
console.log('');

// ── 2. 3결과셋 계약 ─────────────────────────────────────────────────────────────
//   이 SP 는 [열정의 / 행정의 / 셀값] 3개를 준다. 단일 결과셋으로 부르면 열 정의만 받고
//   데이터를 통째로 놓친다 — 조용히 빈 화면이 되므로 계약으로 못박는다.
console.log('[2] 3결과셋 희소행렬 계약');
{
  const s = Date.now();
  const r = await querySpecBomDetail(pool, { BizUnit: BIZ, SpecSeq: SPEC_MAX });
  const ms = Date.now() - s;
  console.log(`  (실측 ${r.stats.colCount}열 × ${r.stats.rowCount}행 / 셀 ${r.stats.cellCount} / ${ms}ms)`);

  check('열(제작호기)이 1개 이상', r.columns.length > 0, `${r.columns.length}열`);
  check('행(사양 상세)이 1개 이상', r.rows.length > 0, `${r.rows.length}행`);
  check('셀이 1개 이상', r.cells.length > 0, `${r.cells.length}칸`);
  check('열 객체 형태 = {colIdx,title,titleSeq}',
    r.columns.every((c) => typeof c.colIdx === 'number' && 'title' in c && 'titleSeq' in c));
  check('행 객체에 사양 7필드가 있다',
    r.rows.every((x) => ['rowIdx', 'specSeq', 'specSerl', 'specGroupName', 'manageCodeName', 'specDetailName', 'specDetailNameK'].every((k) => k in x)));
  check('셀은 [rowIdx,colIdx,value] 3원소 배열 (페이로드 절약 계약)',
    r.cells.every((c) => Array.isArray(c) && c.length === 3));
  check('빈 값 셀은 제외된다 (원본 NULL/공백은 화면상 빈 칸)',
    r.cells.every(([, , v]) => String(v).trim() !== ''));
  check('셀 좌표가 열/행 인덱스 범위 안에 있다',
    (() => {
      const cs = new Set(r.columns.map((c) => c.colIdx));
      const rs = new Set(r.rows.map((x) => x.rowIdx));
      return r.cells.every(([ri, ci]) => rs.has(ri) && cs.has(ci));
    })(), '좌표 이탈 셀이 있으면 화면에 안 그려진다');
  check('density 가 0~100 사이', r.stats.density >= 0 && r.stats.density <= 100, `${r.stats.density}%`);
  check('이 화면은 초 단위가 아니다 (실측 최대 713ms → 5초 이내)', ms < 5000, `${ms}ms`);
}
console.log('');

// ── 3. SpecSeq 가 없으면 SP 가 0행을 준다 (가드 설계의 근거) ─────────────────────
console.log('[3] SpecSeq 의존성 — 좁힘 가드가 불필요한 이유');
{
  const none = await querySpecBomDetail(pool, { BizUnit: BIZ, SpecSeq: 0 });
  const some = await querySpecBomDetail(pool, { BizUnit: BIZ, SpecSeq: SPEC_MAX });
  console.log(`  (SpecSeq=0 → ${none.stats.rowCount}행 / SpecSeq=${SPEC_MAX} → ${some.stats.rowCount}행)`);
  check('SpecSeq 없으면 0행 — SP 가 구조적으로 좁혀준다', none.stats.rowCount === 0, `${none.stats.rowCount}행`);
  check('SpecSeq 있으면 결과가 나온다', some.stats.rowCount > 0);
}
console.log('');

// ── 4. 결정성 — 화면을 결정하는 열·행 정의가 흔들리지 않는가 ─────────────────────
//   셀 결과셋의 반환 순서는 매번 다르지만 **좌표로 배치**하므로 무해하다(probe §6.1).
//   반면 열/행 정의가 흔들리면 화면 자체가 바뀐다. 그래서 여기만 엄격히 본다.
console.log('[4] 결정성 (동일 입력 2회)');
{
  const a = await querySpecBomDetail(pool, { BizUnit: BIZ2, SpecSeq: SPEC2 });
  const b = await querySpecBomDetail(pool, { BizUnit: BIZ2, SpecSeq: SPEC2 });
  const key = (o) => JSON.stringify(o.columns.map((c) => [c.colIdx, c.title]));
  const rkey = (o) => JSON.stringify(o.rows.map((r) => [r.rowIdx, r.specSerl]));
  check('열 정의(colIdx→title)가 2회 동일 — 열 순서가 고정', key(a) === key(b));
  check('행 정의(rowIdx→specSerl)가 2회 동일', rkey(a) === rkey(b));
  check('셀 집합이 2회 동일 (순서는 달라도 무방)',
    (() => {
      const s = (o) => new Set(o.cells.map((c) => c.join('')));
      const A = s(a), B = s(b);
      return A.size === B.size && [...A].every((x) => B.has(x));
    })());
}
console.log('');

// ── 5. API 가드 ────────────────────────────────────────────────────────────────
console.log('[5] API 가드');
{
  const get = async (qs) => (await (await fetch(`${BASE}/api/spec-bom-list/detail${qs}`)).json());
  const cases = [
    ['정상 조회', `?bizUnit=${BIZ}&specSeq=${SPEC_MAX}`, 'ok'],
    ['specSeq 누락 → 400', `?bizUnit=${BIZ}`, 'SPEC_REQUIRED'],
    ['bizUnit 누락 → 400', `?specSeq=${SPEC_MAX}`, 'BAD_PARAM'],
    ['INT32 초과 → 400', `?bizUnit=${BIZ}&specSeq=2147483648`, 'BAD_PARAM'],
    ['비정수 → 400', `?bizUnit=${BIZ}&specSeq=abc`, 'BAD_PARAM'],
    ['음수 → 400', `?bizUnit=${BIZ}&specSeq=-5`, 'BAD_PARAM'],
    ['지수표기 → 400', `?bizUnit=${BIZ}&specSeq=1e9`, 'BAD_PARAM'],
    // INT32 최대값은 유효한 입력이다. 존재하지 않는 사양구조라 0행이 정상 —
    // 여기서 400 이 나오면 경계를 한 칸 잘못 잡은 것이다(off-by-one 감지).
    ['INT32 최대값은 유효', `?bizUnit=${BIZ}&specSeq=2147483647`, 'ok'],
  ];
  for (const [label, qs, expect] of cases) {
    const j = await get(qs);
    const got = j.ok ? 'ok' : j.code;
    check(label, got === expect, `기대 ${expect} / 실제 ${got}`);
  }
  const j = await get(`?bizUnit=${BIZ}&specSeq=${SPEC_MAX}`);
  check('응답에 columns/rows/cells 가 모두 있다',
    !!j.data?.columns && !!j.data?.rows && !!j.data?.cells);
  check('meta 에 colCount/rowCount/cellCount/density 가 있다',
    ['colCount', 'rowCount', 'cellCount', 'density'].every((k) => k in (j.meta ?? {})));
}
console.log('');

// ── 6. 화면 표시 계약 ───────────────────────────────────────────────────────────
//   스모크에 UI 참조가 없으면 화면 상수를 지워도 초록불이 된다(2003774 R04 QA 지적).
console.log('[6] 화면 표시 계약');
{
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../../pages/spec-bom-list/index.js', import.meta.url), 'utf8');
  const m = src.match(/ROW_COLS\s*=\s*\[([\s\S]*?)\]/);
  const keys = m ? [...m[1].matchAll(/key:\s*'([^']+)'/g)].map((x) => x[1]) : null;
  // 원본 시트4(ControlSeq=4) 의 Col 순서 실측 — 고정 리터럴로 못박는다.
  const EXPECTED = ['specSerl', 'specGroupName', 'manageCodeName', 'specDetailName', 'specDetailNameK'];
  check('ROW_COLS 가 페이지에 존재한다', Array.isArray(keys), `${keys?.length}`);
  check('좌측 고정열이 원본 시트4 Col 순서와 일치 (고정 기대값)',
    JSON.stringify(keys) === JSON.stringify(EXPECTED), keys?.join(',') ?? '-');
  check('타임아웃이 배선되어 있고 풀 전역(60s)보다 짧다',
    QUERY_TIMEOUT_MS > 0 && QUERY_TIMEOUT_MS < 60000, `${QUERY_TIMEOUT_MS}ms`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
await pool.close();
process.exit(fails.length ? 1 : 0);
