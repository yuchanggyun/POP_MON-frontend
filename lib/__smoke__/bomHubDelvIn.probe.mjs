// READ-ONLY 회귀 테스트: BOMHub 구매입고현황(2003774) SP 계약 검증.
// 실행: node lib/__smoke__/bomHubDelvIn.probe.mjs           (frontend/ 에서)
//       node lib/__smoke__/bomHubDelvIn.probe.mjs --wide     ← 광역(BizUnit 단독) 케이스까지 포함
//
// ─── 2026-07-28 R04 재작성 (R02 QA 지적8) ────────────────────────────────────────
// 이전 판의 문제 2가지를 고쳤다:
//   (1) **assert 0건** — 값을 출력만 하고 아무것도 검증하지 않아, 회귀가 나도 "실행됐다"로 보였다.
//       → 기대값을 명시하고 어긋나면 FAIL + exit 1. CI/수동 어느 쪽이든 회귀를 잡는다.
//   (2) **매 실행마다 광역 조회를 운영에 걸었다** — 첫 케이스가 `params: {}` 라 BizUnit=0(전체)이었다.
//       사본 SP의 TOP 20000 은 반환만 줄일 뿐 **서버 작업량은 그대로**다(DEPLOY.md §4.3 실측).
//       → 기본 실행은 좁힌 케이스만. 광역은 `--wide` 를 명시할 때만 돈다.
//
// 기대값의 출처는 전부 실측이며 근거를 각 케이스에 적었다. 데이터가 늘면 행수는 변할 수 있으므로
// 행수는 "고정값"이 아니라 **불변식(invariant)** 으로 검증한다(예: 상한 이하, 0 초과, 대소관계).
import { getPool } from '../db.mjs';
import {
  queryDelvIn, toDelvInEnvelope, countSerialsInRange, judgeSerialRange,
  SP_TOP_N, SERIAL_ALWAYS_OK, SERIAL_MAX_ABS, SERIAL_MAX_RATIO, QUERY_TIMEOUT_MS,
} from '../bomHubDelvIn.mjs';

const WIDE = process.argv.includes('--wide');

let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

/** 원본 그리드(_TCAPgmSheets, PgmSeq=2003774) 실측 23컬럼. SP 결과셋과 집합이 같아야 한다. */
const EXPECTED_COLS = [
  'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'ProdPlanSeq', 'ProdPlanNo', 'ModelSeq', 'ModelName',
  'SerialNo', 'DvSerialNo', 'SpecSerl', 'SpecDetailName', 'SpecDetailNameK',
  'BomOrderSeq', 'BomOrderSerl', 'TopItemNo', 'AssyItemNo', 'ItemNo',
  'OrderQty', 'DelvInQty', 'NonDelvInQty', 'RequestDate', 'ProcTypeName', 'PartYN',
];

const BIZ = 2;
const MODEL_ERL18C = 20014121; // 실측 1,818행 / 약 1.0초 (출하완료제외 ON)

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('모드:', WIDE ? '--wide (광역 포함)' : '기본 (좁힌 케이스만)');
console.log('');

// ── 1. 봉투 기본값이 원본 화면 DefaultValue 와 일치하는가 (R02 지적7) ──────────────
console.log('[1] 봉투 기본값 — 원본 _TCAPgmControls.DefaultValue 준수');
{
  const env = toDelvInEnvelope({ BizUnit: BIZ });
  check("InOutCheckYN 기본 '1' (원본 txtInOutCheckYN.DefaultValue='1')",
    env.InOutCheckYN === '1', `실제 '${env.InOutCheckYN}'`);
  check("PartYN 기본 '0' (원본 txtPartYN.DefaultValue='')",
    env.PartYN === '0', `실제 '${env.PartYN}'`);
  check('SrartDate 오타 계약 유지 (StartDate 로 고치면 기간조건이 무시된다)',
    Object.prototype.hasOwnProperty.call(env, 'SrartDate') && !('StartDate' in env));
}
console.log('');

// ── 2. SP 결과셋 계약 ────────────────────────────────────────────────────────────
console.log(`[2] SP 결과셋 계약 — 기종 ERL18C(${MODEL_ERL18C})`);
{
  const s = Date.now();
  const { columns, rows, atCap } = await queryDelvIn(pool, { BizUnit: BIZ, ModelSeq: MODEL_ERL18C });
  const ms = Date.now() - s;
  console.log(`  (실측 ${rows.length}행 / ${columns.length}열 / ${ms}ms)`);

  check('행이 1건 이상 조회된다', rows.length > 0, `${rows.length}행`);
  check(`컬럼 23개 (원본 그리드와 동수)`, columns.length === EXPECTED_COLS.length, `${columns.length}개`);
  check('컬럼 집합이 원본 그리드와 동일',
    EXPECTED_COLS.every((c) => columns.includes(c)) && columns.every((c) => EXPECTED_COLS.includes(c)),
    `SP에만=[${columns.filter((c) => !EXPECTED_COLS.includes(c))}] 그리드에만=[${EXPECTED_COLS.filter((c) => !columns.includes(c))}]`);
  check(`행수가 SP 상한(${SP_TOP_N}) 이하`, rows.length <= SP_TOP_N, `${rows.length}행`);
  check('atCap 이 행수-상한 관계와 일치', atCap === (rows.length >= SP_TOP_N), `atCap=${atCap}, rows=${rows.length}`);
  check('atCap=false 여야 함(이 조건은 상한 미만이 정상)', atCap === false);

  // 정렬 계약: SQL ORDER BY ItemNo,… 가 살아있는가. 앱에서 재정렬하면 여기서 깨진다.
  // ⚠ JS 비교로 DB 콜레이션을 흉내내지 않는다 — 'ItemNo 가 비내림차순인가'만 느슨하게 본다.
  //   (대소문자·하이픈 순서는 Korean_Wansung_CI_AS 와 JS 가 다르므로 엄격 비교는 거짓 FAIL 을 만든다.)
  const itemNos = rows.map((r) => String(r.ItemNo ?? ''));
  const distinct = new Set(itemNos).size;
  check('ItemNo 가 그룹으로 뭉쳐 있다(정렬이 SQL 에서 적용된 흔적)',
    (() => { const seen = new Set(); let breaks = 0; let prev = null;
      for (const v of itemNos) { if (v !== prev) { if (seen.has(v)) breaks++; seen.add(v); prev = v; } }
      return breaks === 0; })(),
    `고유 ItemNo ${distinct}개`);
}
console.log('');

// ── 3. 출하완료제외 플래그가 실제로 결과를 바꾸는가 (지적7 회귀 감지) ──────────────
console.log('[3] 출하완료제외 플래그 반영');
{
  const on = await queryDelvIn(pool, { BizUnit: BIZ, ModelSeq: MODEL_ERL18C, InOutCheckYN: '1' });
  const off = await queryDelvIn(pool, { BizUnit: BIZ, ModelSeq: MODEL_ERL18C, InOutCheckYN: '0' });
  console.log(`  (ON ${on.rows.length}행 / OFF ${off.rows.length}행)`);
  check('ON 행수 < OFF 행수 (제외가 실제로 걸린다)',
    on.rows.length < off.rows.length, `ON=${on.rows.length} OFF=${off.rows.length}`);
  check('기본값 호출이 ON 과 같은 결과 (기본값=1 이므로)',
    (await queryDelvIn(pool, { BizUnit: BIZ, ModelSeq: MODEL_ERL18C })).rows.length === on.rows.length);
}
console.log('');

// ── 4. 호기 선택도 판정 (지적2·5 회귀 감지) ──────────────────────────────────────
console.log('[4] 호기 범위 선택도 — DB 실측 기반 가드');
{
  const wide = await countSerialsInRange(pool, { BizUnit: BIZ, SerialNoFrom: '0', SerialNoTo: 'z' });
  const none = await countSerialsInRange(pool, { BizUnit: BIZ, SerialNoFrom: 'ZZZZ9', SerialNoTo: 'ZZZZ9' });
  const one = await countSerialsInRange(pool, { BizUnit: BIZ, SerialNoFrom: '2026_001', SerialNoTo: '2026_001' });
  console.log(`  (0~z → ${wide.matched}/${wide.total}호기, 없는호기 → ${none.matched}, 정확1건 → ${one.matched})`);
  check(`'0 ~ z' 가 차단 판정된다`, judgeSerialRange(wide).ok === false, `matched=${wide.matched}`);
  check('존재하지 않는 호기는 NONE 판정', judgeSerialRange(none).reason === 'NONE', `matched=${none.matched}`);
  check('정확 1건은 통과 판정', judgeSerialRange(one).ok === true, `matched=${one.matched}`);
  check('total 이 사업부문 전체 호기 수로 채워진다', wide.total > 0, `total=${wide.total}`);

  // ★ 판정이 조회 옵션(출하완료제외)에 흔들리지 않아야 한다 — R04 QA H-2.
  //   반영하던 때는 같은 범위가 5호기 ↔ 100호기로 20배 흔들려 과잉 차단이 났다.
  const a = await countSerialsInRange(pool, { BizUnit: BIZ, SerialNoFrom: '0001', SerialNoTo: '0132', InOutCheckYN: '1' });
  const b = await countSerialsInRange(pool, { BizUnit: BIZ, SerialNoFrom: '0001', SerialNoTo: '0132', InOutCheckYN: '0' });
  check('선택도 판정이 출하완료제외 값에 영향받지 않는다',
    a.matched === b.matched, `ON=${a.matched} OFF=${b.matched}`);

  // ── 판정 규칙 단위 검증 (DB 없이 순수 로직) ────────────────────────────────────
  // ⚠ 기대값에 **상수를 쓰지 않는다.** 초판은 `matched: SERIAL_MAX_ABS + 1` 처럼 상수로 기대값을
  //   만들었는데, 그러면 상수를 어떻게 바꿔도 관계식이 따라 움직여 **영원히 통과**한다(자기참조).
  //   실제로 SERIAL_MAX_ABS 를 30→99999 로 무력화하는 변이를 넣었더니 24/24 초록이었다.
  //   → 계약을 지키려면 기대값은 **고정 리터럴**이어야 한다. 상수를 바꾸면 여기가 빨개져야 정상이다.
  check('10호기 이하는 비율과 무관하게 통과 (고정 기대값)',
    judgeSerialRange({ matched: 10, total: 10 }).ok === true);
  check('31호기는 절대값(30)으로 차단 (고정 기대값)',
    judgeSerialRange({ matched: 31, total: 100000 }).ok === false);
  check('30호기는 통과 — 경계 off-by-one 감지 (고정 기대값)',
    judgeSerialRange({ matched: 30, total: 100000 }).ok === true);
  check('전체의 50% 이상은 비율로 차단 — 작은 사업부문 보호 (고정 기대값)',
    judgeSerialRange({ matched: 12, total: 20 }).ok === false, '12/20');
  check('중간 규모는 통과 (고정 기대값)',
    judgeSerialRange({ matched: 12, total: 393 }).ok === true, '12/393');
  check('없는 호기는 NONE (고정 기대값)',
    judgeSerialRange({ matched: 0, total: 155 }).reason === 'NONE');

  // 상수 자체가 계약대로인지도 직접 못박는다 — 값이 바뀌면 여기서 먼저 드러난다.
  check('SERIAL_ALWAYS_OK === 10', SERIAL_ALWAYS_OK === 10, `${SERIAL_ALWAYS_OK}`);
  check('SERIAL_MAX_ABS === 30', SERIAL_MAX_ABS === 30, `${SERIAL_MAX_ABS}`);
  check('SERIAL_MAX_RATIO === 0.5', SERIAL_MAX_RATIO === 0.5, `${SERIAL_MAX_RATIO}`);
}
console.log('');

// ── 4b. 요청 타임아웃이 배선되어 있는가 (ARCH-01 A-1 / ARCH-02 §3) ─────────────────
//   조건 검증은 분포에 의존하므로 상한을 만들지 못한다. 분포 비의존 방어선이 살아있는지 확인한다.
//   ⚠ 실제 중단 동작은 BOMHUB_DELVIN_TIMEOUT_MS 를 짧게 준 서버에서 별도 검증했다
//     (7.0초 SP → 2.03초 400 TIMEOUT, DB 실행도 취소 확인). 여기서는 배선만 본다.
console.log('[4b] 요청 타임아웃 배선');
{
  check('QUERY_TIMEOUT_MS 가 양수', Number.isInteger(QUERY_TIMEOUT_MS) && QUERY_TIMEOUT_MS > 0, `${QUERY_TIMEOUT_MS}ms`);
  check('풀 전역(60s)보다 짧다 — 짧아야 의미가 있다', QUERY_TIMEOUT_MS < 60000, `${QUERY_TIMEOUT_MS}ms`);
  check('정상 사용 실측 최대(11.9초)보다 여유가 있다', QUERY_TIMEOUT_MS > 12000, `${QUERY_TIMEOUT_MS}ms`);
}
console.log('');

// ── 5. (옵트인) 광역 조회 — 운영 부하가 크므로 --wide 없이는 돌지 않는다 ──────────
if (WIDE) {
  console.log('[5] 광역 조회 (--wide) — 운영에 수십 초 부하를 준다');
  for (const p of [{ BizUnit: 2 }, { BizUnit: 1 }]) {
    const s = Date.now();
    const { rows, atCap } = await queryDelvIn(pool, p);
    console.log(`  BizUnit=${p.BizUnit}: ${rows.length}행 / atCap=${atCap} / ${Date.now() - s}ms`);
    check(`BizUnit=${p.BizUnit} 광역도 상한을 넘지 않는다`, rows.length <= SP_TOP_N, `${rows.length}행`);
  }
} else {
  console.log('[5] 광역 조회 — 건너뜀 (--wide 로 실행하면 포함). 운영 부하 회피');
}
console.log('');

// ── 6. 화면 표시 계약 — 열 순서·숨김열 (R04 QA: "스모크가 감지 못함") ──────────────
//   지적: ORIGINAL_COL_ORDER 를 지워도 스모크가 초록이었다. 스모크에 UI 참조가 0건이었기 때문.
//   → 페이지 소스에서 상수를 **직접 읽어** 원본 메타와 대조한다.
//     ⚠ 기대값을 상수에서 만들면 자기참조가 되어 영원히 통과한다(§4 주석과 같은 함정).
//        그래서 기대값은 **원본 메타 실측을 옮긴 고정 리터럴**로 둔다.
console.log('[6] 화면 표시 계약 — 열 순서·숨김열');
{
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../../pages/bom-hub-delvin/index.js', import.meta.url), 'utf8');
  const pick = (name) => {
    const m = src.match(new RegExp(`${name}\\s*=\\s*(?:new Set\\()?\\[([\\s\\S]*?)\\]`));
    return m ? m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : null;
  };

  // 원본 _TCAPgmSheets(2003774) Col 오름차순 실측 — 운영 메타 EVDMCommon 기준
  const ORDER_EXPECTED = [
    'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'ProdPlanSeq', 'ProdPlanNo', 'ModelSeq', 'ModelName',
    'SerialNo', 'DvSerialNo', 'SpecSerl', 'SpecDetailName', 'SpecDetailNameK',
    'BomOrderSeq', 'BomOrderSerl', 'TopItemNo', 'AssyItemNo', 'ItemNo',
    'OrderQty', 'DelvInQty', 'NonDelvInQty', 'RequestDate', 'ProcTypeName', 'PartYN',
  ];
  // 원본 ControlKey 에 HID 가 붙은 열 실측 — 9개. 추측하지 말 것(이전 7개는 추측이라 2개 누락됐다).
  const HIDDEN_EXPECTED = [
    'OrderInfoSeq', 'BizUnit', 'SpecSeq', 'ProdPlanSeq', 'ModelSeq',
    'SpecSerl', 'BomOrderSeq', 'BomOrderSerl', 'PartYN',
  ];

  const order = pick('ORIGINAL_COL_ORDER');
  const hidden = pick('HIDDEN_BY_DEFAULT');
  check('ORIGINAL_COL_ORDER 가 페이지에 존재한다', Array.isArray(order), `${order && order.length}`);
  check('열 순서가 원본 Col 순과 문자 단위로 일치 (고정 기대값)',
    JSON.stringify(order) === JSON.stringify(ORDER_EXPECTED),
    order ? `첫 불일치=${ORDER_EXPECTED.find((c, i) => order[i] !== c) ?? '-'}` : '상수 없음');
  check('숨김열이 원본 HID 9개와 일치 (고정 기대값)',
    hidden && hidden.length === HIDDEN_EXPECTED.length && HIDDEN_EXPECTED.every((c) => hidden.includes(c)),
    hidden ? `현재 ${hidden.length}개, 누락=[${HIDDEN_EXPECTED.filter((c) => !hidden.includes(c))}]` : '상수 없음');
  check('기본 표시열 = 23 - 9 = 14열 (원본과 동수)',
    order && hidden && order.filter((c) => !hidden.includes(c)).length === 14,
    order && hidden ? `${order.filter((c) => !hidden.includes(c)).length}열` : '-');
}
console.log('');

// ── 7. SP 드리프트 감시 (설계자1 ARCH-02 §1.4 "가장 중요한 권고") ──────────────────
//   웹의 조회조건 검증은 SP 조건절을 복사해 온 것이라, 운영 SP가 바뀌면 조용히 낡는다.
//   조회 경로에서는 비차단 경고지만, **여기서는 실패로 드러낸다.**
console.log('[7] SP 조건절 드리프트 감시');
{
  const { checkSpDrift } = await import('../spDrift.mjs');
  const { DELVIN_DRIFT_FIXTURE } = await import('../bomHubDelvIn.mjs');
  const res = await checkSpDrift(pool, DELVIN_DRIFT_FIXTURE);
  console.log(`  (status=${res.status} fingerprint=${String(res.fingerprint).slice(0, 16)}…)`);

  // UNKNOWN 을 통과로 처리하지 않는다 — 확인 못 한 것은 이상 없음이 아니다.
  check('드리프트 확인이 가능하다 (VIEW DEFINITION 권한)',
    res.status !== 'UNKNOWN', res.reason ?? '');
  check('운영 SP 조건절이 기준과 일치한다',
    res.status === 'OK',
    res.diffs.map((d) => `${d.key}:${d.kind}`).join(', ') || '-');
  check('감시 대상 조각이 5개 등록되어 있다',
    Object.keys(DELVIN_DRIFT_FIXTURE.snippets).length === 5,
    `${Object.keys(DELVIN_DRIFT_FIXTURE.snippets).length}개`);

  // 감시가 실제로 동작하는지 — 기준을 일부러 틀리게 만들면 DRIFT 가 나야 한다.
  // (이걸 안 하면 "항상 OK 를 반환하는 감시"를 통과로 착각한다.)
  const tampered = {
    ...DELVIN_DRIFT_FIXTURE,
    snippets: {
      ...DELVIN_DRIFT_FIXTURE.snippets,
      base_table: { ...DELVIN_DRIFT_FIXTURE.snippets.base_table, text: 'FROM SomeOtherTable AS A' },
    },
  };
  const t = await checkSpDrift(pool, tampered);
  check('기준을 틀리게 하면 DRIFT 로 검출된다 (감시 자체의 유효성)',
    t.status === 'DRIFT' && t.diffs.some((d) => d.key === 'base_table'),
    `status=${t.status}`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) { fails.forEach((f) => console.log('  ✗ ' + f)); }
await pool.close();
process.exit(fails.length ? 1 : 0);
