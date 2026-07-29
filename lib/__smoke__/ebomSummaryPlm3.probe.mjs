// READ-ONLY 회귀 테스트: Summarized 설계BOM조회PLM3th_evdm(2003548) — 1세대(2003393)의 3세대 판.
// 실행: node lib/__smoke__/ebomSummaryPlm3.probe.mjs  (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//       BASE=http://localhost:3220 node lib/__smoke__/ebomSummaryPlm3.probe.mjs
//
// 규율(2003774·2003268 스모크와 동일):
//   · 값을 출력만 하지 않는다 — 어긋나면 exit 1
//   · 기대값에 상수를 쓰지 않는다(자기참조 방지). 계약은 **고정 리터럴**로 못박는다
//   · 행수는 데이터 증가로 변하므로 **불변식**으로 본다
import { getPool } from '../db.mjs';
import {
  queryEbomSummary, toEbomEnvelope, isSupportedBizUnit,
  BIZUNIT_TO_BIZGROUP, BIZUNIT_TO_BIZGROUP_3TH, EBOM_FIELDS,
  EBOM_GEN1, EBOM_GEN3, QUERY_TIMEOUT_MS_3TH,
} from '../ebomSummary.mjs';
const SP_NAME = EBOM_GEN3.sp;
const QUERY_TIMEOUT_MS = QUERY_TIMEOUT_MS_3TH;
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

// 운영 실측 표본 (probe §D-2). ★ 품번마다 BIZ_GROUP 이 정해져 있어 bizUnit 이 맞아야 결과가 나온다.
const S_MAX = { itemNo: '2110CC-0001', bizUnit: 1 };   // 272행 / 1.6초 (3세대 최대급)
const S_BIG = { itemNo: '4110DX-0042', bizUnit: 7 };   // 169행 (RD)
const S_MID = { itemNo: '2112CC-0006', bizUnit: 1 };   // 270행

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('API:', BASE);
console.log('');

// ── 1. SP 등록·봉투 계약 ────────────────────────────────────────────────────────
console.log('[1] SP 등록 및 봉투 계약');
{
  const meta = SP_WHITELIST[SP_NAME];
  check('SP 가 화이트리스트에 등록되어 있다', !!meta, SP_NAME);
  check('serviceSeq === 2002876 (고정 기대값)', meta?.serviceSeq === 2002876, String(meta?.serviceSeq));
  check("block === 'DataBlock2' (고정 기대값)", meta?.block === 'DataBlock2', String(meta?.block));
  check('pgmSeq === 2003548 (고정 기대값)', meta?.pgmSeq === 2003548, String(meta?.pgmSeq));

  const env = toEbomEnvelope({ ItemNo: 'X', BizUnit: 2 });
  check('입력 계약 = ItemNo/BizUnit/ItemBomRev/Qty (고정 기대값)',
    JSON.stringify(EBOM_FIELDS) === JSON.stringify(['ItemNo', 'BizUnit', 'ItemBomRev', 'Qty']),
    EBOM_FIELDS.join(','));
  check('화이트리스트 밖 키는 봉투에서 제거된다', !('Evil' in toEbomEnvelope({ ItemNo: 'X', Evil: 1 })));
  check("ItemBomRev 미지정은 '' 로 두어 SP 기본분기('00')를 타게 한다", env.ItemBomRev === '');
}
console.log('');

// ── 2. BizUnit → BIZ_GROUP 매핑 (SP 원문에서 옮긴 계약) ──────────────────────────
//   이 표가 틀리면 화면이 항상 0행을 준다. 조사 중 실제로 겪은 함정이라 계약으로 못박는다.
console.log('[2] BizUnit → BIZ_GROUP 매핑 (3세대는 1세대와 다르다)');
{
  // EVDM_SPDEBOM3thSpread 본문 CASE 문 실측 — 고정 리터럴. 1세대(12개)와 달리 **10개**다.
  const EXPECTED = {
    1: '2000', 2: '5000', 5: '1000', 6: '3000', 7: '7000',
    8: '6000', 9: '4000', 10: '9000', 11: '10000', 25: '13000',
  };
  check('3세대 매핑 10종 (고정 기대값)', Object.keys(BIZUNIT_TO_BIZGROUP_3TH).length === 10,
    `${Object.keys(BIZUNIT_TO_BIZGROUP_3TH).length}종`);
  check('매핑 내용이 EVDM_SPDEBOM3thSpread 원문과 일치 (고정 기대값)',
    JSON.stringify(BIZUNIT_TO_BIZGROUP_3TH) === JSON.stringify(EXPECTED));
  // ★ 이 화면의 핵심 계약: 1세대에 있고 3세대에 없는 사업부문이 존재한다.
  //   같다고 가정하면 그 사업부문에서 조용히 0행이 된다.
  check('17(트럭)은 1세대에만 있다 — 3세대 미지원', 
    17 in BIZUNIT_TO_BIZGROUP && !(17 in BIZUNIT_TO_BIZGROUP_3TH));
  check('33(특장 별칭)은 1세대에만 있다 — 3세대 미지원',
    33 in BIZUNIT_TO_BIZGROUP && !(33 in BIZUNIT_TO_BIZGROUP_3TH));
  check('1세대 12종 / 3세대 10종 — 차이 2종 (고정 기대값)',
    Object.keys(BIZUNIT_TO_BIZGROUP).length === 12 && Object.keys(BIZUNIT_TO_BIZGROUP_3TH).length === 10);
  check('지원 판정이 세대를 구분한다',
    isSupportedBizUnit(25, EBOM_GEN3) && !isSupportedBizUnit(17, EBOM_GEN3) && isSupportedBizUnit(17, EBOM_GEN1));
}
console.log('');

// ── 3. SP 결과셋 계약 ───────────────────────────────────────────────────────────
console.log('[3] SP 결과셋 계약');
{
  const s = Date.now();
  const { columns, rows } = await queryEbomSummary(pool, { ItemNo: S_MID.itemNo, BizUnit: S_MID.bizUnit }, {}, EBOM_GEN3);
  const ms = Date.now() - s;
  console.log(`  (실측 ${rows.length}행 / ${columns.length}열 / ${ms}ms)`);

  check('행이 1건 이상', rows.length > 0, `${rows.length}행`);
  check('컬럼 30개 (운영 실측 고정 기대값)', columns.length === 30, `${columns.length}개`);
  // 원본 그리드가 표시하는 열 중 SP 가 실제로 주는 것 — 이게 빠지면 화면이 빈다
  for (const c of ['BOMLevel', 'ItemName', 'ItemNo', 'Qty', 'UnitName', 'StkQty', 'PurPrice']) {
    check(`필수 컬럼 ${c} 존재`, columns.includes(c));
  }
  // ★ BOMLevel 은 숫자가 아니라 **계층 경로 문자열**이다: '01', '01-01', '01-02-01' …
  //   초판 assert 가 `Number(BOMLevel) >= 0` 이었는데 이게 FAIL 로 잡혀 화면 결함까지 드러났다
  //   (index.js 가 Number() 로 들여쓰기 깊이를 계산해 '01-02' 에서 NaN 이 됐다).
  //   → 계약을 정확히 못박는다. 이 형식이 깨지면 화면 들여쓰기가 무너진다.
  //   ⚠ 세그먼트 **자릿수는 고정이 아니다.** 실측 250행에서 대부분 2자리지만
  //     `'01-02-24-1'` 처럼 마지막이 1자리인 값이 39건 있었다(`\d{2}` 로 쓰면 거짓 FAIL).
  check("BOMLevel 이 '01' / '01-02-24-1' 형태의 계층 경로 문자열",
    rows.every((r) => /^\d+(-\d+)*$/.test(String(r.BOMLevel ?? '').trim())),
    `예: ${rows.slice(0, 3).map((r) => JSON.stringify(r.BOMLevel)).join(', ')}`);
  check('최상위 행의 BOMLevel 은 하이픈이 없다(깊이 0)',
    rows.some((r) => !String(r.BOMLevel ?? '').includes('-')));
  check('깊이가 0 이상 8 이하 — 화면 들여쓰기가 감당하는 범위',
    rows.every((r) => String(r.BOMLevel ?? '').split('-').length - 1 <= 8),
    `최대 깊이 ${Math.max(...rows.map((r) => String(r.BOMLevel ?? '').split('-').length - 1))}`);
  check('이 화면은 10초 안에 끝난다 (운영 실측 최악 1.5초)', ms < 10000, `${ms}ms`);
}
console.log('');

// ── 4. 정렬 결정성 (2003774 와 달리 결정적이어야 한다) ───────────────────────────
console.log('[4] 정렬 결정성 (동일 입력 2회)');
{
  const a = await queryEbomSummary(pool, { ItemNo: S_MID.itemNo, BizUnit: S_MID.bizUnit }, {}, EBOM_GEN3);
  const b = await queryEbomSummary(pool, { ItemNo: S_MID.itemNo, BizUnit: S_MID.bizUnit }, {}, EBOM_GEN3);
  const seq = (o) => JSON.stringify(o.rows.map((r) => [r.BOMLevel, r.ItemNo]));
  check('행 순서가 2회 동일 — 사본 SP 가 불필요한 근거', seq(a) === seq(b),
    `${a.rows.length} vs ${b.rows.length}행`);
}
console.log('');

// ── 5. API 가드 ────────────────────────────────────────────────────────────────
console.log('[5] API 가드');
{
  const get = async (qs) => (await (await fetch(`${BASE}/api/ebom-summary-plm3/list${qs}`)).json());
  const cases = [
    ['정상 조회', `?itemNo=${S_MID.itemNo}&bizUnit=${S_MID.bizUnit}`, 'ok'],
    ['itemNo 누락 → 400', `?bizUnit=2`, 'ITEMNO_REQUIRED'],
    ['bizUnit 누락 → 400', `?itemNo=${S_MID.itemNo}`, 'BAD_PARAM'],
    ['미지원 사업부문 → 400', `?itemNo=${S_MID.itemNo}&bizUnit=99`, 'BIZUNIT_UNSUPPORTED'],
    ['% 와일드카드 → 400', `?itemNo=%25&bizUnit=2`, 'ITEMNO_INVALID'],
    ['공백 포함 → 400', `?itemNo=a%20b&bizUnit=2`, 'ITEMNO_INVALID'],
    ['INT32 초과 → 400', `?itemNo=${S_MID.itemNo}&bizUnit=2147483648`, 'BAD_PARAM'],
    ['없는 품번은 200/0행 (오류 아님)', `?itemNo=NOSUCH_XYZ&bizUnit=2`, 'ok'],
    // ★ 1세대에서는 유효하지만 3세대는 미지원 — 조용한 0행이 아니라 400 이어야 한다
    ['bizUnit=17 → 400 (3세대 미지원)', `?itemNo=${S_MID.itemNo}&bizUnit=17`, 'BIZUNIT_UNSUPPORTED'],
    ['bizUnit=33 → 400 (3세대 미지원)', `?itemNo=${S_MID.itemNo}&bizUnit=33`, 'BIZUNIT_UNSUPPORTED'],
    ['bizUnit=25 → 유효 (3세대 지원)', `?itemNo=${S_MID.itemNo}&bizUnit=25`, 'ok'],
  ];
  for (const [label, qs, expect] of cases) {
    const j = await get(qs);
    const got = j.ok ? 'ok' : j.code;
    check(label, got === expect, `기대 ${expect} / 실제 ${got}`);
  }
  // 세대 표기와 매핑값이 응답에 정확히 실리는가
  const j1 = await get(`?itemNo=${S_MID.itemNo}&bizUnit=${S_MID.bizUnit}`);
  check('meta.bizGroup 이 3세대 매핑값과 일치',
    j1.meta?.bizGroup === BIZUNIT_TO_BIZGROUP_3TH[S_MID.bizUnit], String(j1.meta?.bizGroup));
  check("meta.generation === 'PLM3th' — 1세대 응답과 구분된다",
    j1.meta?.generation === 'PLM3th', String(j1.meta?.generation));
}
console.log('');

// ── 6. 화면 표시 계약 ───────────────────────────────────────────────────────────
//   스모크에 UI 참조가 없으면 화면 상수를 지워도 초록불이 된다(2003774 R04 QA 지적).
console.log('[6] 화면 표시 계약');
{
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../../pages/ebom-summary-plm3/index.js', import.meta.url), 'utf8');
  const m = src.match(/GRID_COLS\s*=\s*\[([\s\S]*?)\n\];/);
  const keys = m ? [...m[1].matchAll(/key:\s*'([^']+)'/g)].map((x) => x[1]) : null;
  // 원본 _TCAPgmSheets(2003393) Col 순 − HID 13개 = 표시 24열. 고정 리터럴.
  const EXPECTED = [
    'BOMLevel', 'ItemName', 'ItemNo', 'MAXITEMNO', 'Spec', 'ItemSName',
    'ItemEngName', 'ItemEngSName', 'ItemRemark', 'UnitName', 'AssetName',
    'Qty', 'Price', 'Amt', 'Location', 'Remark', 'SrartDate', 'EndDate',
    'PurPrice', 'PurAmt', 'PurCustName', 'CurrName', 'StkQty', 'LocationNo',
  ];
  check('GRID_COLS 가 페이지에 존재한다', Array.isArray(keys), `${keys?.length}`);
  check('표시열 24개가 원본 Col 순과 일치 (고정 기대값)',
    JSON.stringify(keys) === JSON.stringify(EXPECTED),
    keys ? `첫 불일치=${EXPECTED.find((c, i) => keys[i] !== c) ?? '-'}` : '상수 없음');
  // 원본에서도 빈칸인 6열을 임의로 지우면 원본과 다른 화면이 된다
  check("SP 미제공 6열이 sp:false 로 유지된다 (원본 재현)",
    ['ItemEngName', 'ItemEngSName', 'ItemRemark', 'Location', 'SrartDate', 'EndDate']
      .every((k) => new RegExp(`key:\\s*'${k}'[^}]*sp:\\s*false`).test(m?.[1] ?? '')));
  check("원본 오타 'SrartDate' 를 그대로 쓴다 (StartDate 로 고치면 매칭 실패)",
    keys?.includes('SrartDate') && !keys?.includes('StartDate'));
  check('타임아웃이 배선되어 있고 풀 전역(60s)보다 짧다',
    QUERY_TIMEOUT_MS > 0 && QUERY_TIMEOUT_MS < 60000, `${QUERY_TIMEOUT_MS}ms`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
await pool.close();
process.exit(fails.length ? 1 : 0);
