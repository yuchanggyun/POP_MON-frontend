// READ-ONLY 회귀 테스트: BOMHub 자재정보주간조회_EVDM(2003637).
// 실행: node lib/__smoke__/pbomWeekly.probe.mjs   (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//
// 이 화면은 20화면 중 2003774 다음으로 무겁고, **원본에 ORDER BY 가 없다.**
// 그래서 다른 화면과 검증 항목이 다르다 — 기간 상한·앱 정렬 결정성·체크박스 직렬화가 핵심이다.
import { getPool } from '../db.mjs';
import {
  queryPbomWeekly, toWeeklyEnvelope, WEEKLY_FIELDS, SP_NAME,
  MAX_RANGE_DAYS, ROW_CAP, QUERY_TIMEOUT_MS, SORT_KEYS, isYmd, rangeDays, todayYmd,
} from '../pbomWeekly.mjs';
import { SP_WHITELIST } from '../ksXml.mjs';

const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0;
const fails = [];
function check(label, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fails.push(`${label}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${label}  ${detail}`); }
}

const BIZ = 2;           // 운영 실측: 기본값(오늘 하루) 16,468행 / 4.6초
const TODAY = todayYmd();

const pool = await getPool();
console.log('DB:', process.env.DB_HOST + ':' + process.env.DB_PORT, '/', process.env.DB_NAME);
console.log('API:', BASE, '/ 오늘:', TODAY);
console.log('');

// ── 1. SP 등록·봉투 계약 ────────────────────────────────────────────────────────
console.log('[1] SP 등록 및 봉투 계약');
{
  const meta = SP_WHITELIST[SP_NAME];
  check('SP 가 화이트리스트에 등록되어 있다', !!meta, SP_NAME);
  check('serviceSeq === 2002876 (고정 기대값)', meta?.serviceSeq === 2002876, String(meta?.serviceSeq));
  check("block === 'DataBlock2' (고정 기대값)", meta?.block === 'DataBlock2', String(meta?.block));
  check('pgmSeq === 2003637 (고정 기대값)', meta?.pgmSeq === 2003637, String(meta?.pgmSeq));
  check('입력 12필드 (운영본 OPENXML WITH 실측)', WEEKLY_FIELDS.length === 12, `${WEEKLY_FIELDS.length}개`);
  check("★ 원본 오타 'SrartDate' 를 계약으로 유지 (StartDate 로 고치면 기간조건 무시)",
    WEEKLY_FIELDS.includes('SrartDate') && !WEEKLY_FIELDS.includes('StartDate'));

  // ★★ 체크박스 직렬화 — 이 화면 최대 함정. 고정 리터럴로 못박는다.
  const env = toWeeklyEnvelope({ BizUnit: BIZ });
  check("InOutCheckYN 기본 '1' (원본 DefaultValue='1')", env.InOutCheckYN === '1', env.InOutCheckYN);
  check("POYn 기본 '1' (원본 DefaultValue='1')", env.POYn === '1', env.POYn);
  check("PDYn 기본 '1' (원본 DefaultValue='1')", env.PDYn === '1', env.PDYn);
  check("IsStop 기본 '0' (원본 '' → '0' 직렬화)", env.IsStop === '0', env.IsStop);
  check("PartYN 기본 '0' (원본 '' → '0' 직렬화)", env.PartYN === '0', env.PartYN);
  check("빈 문자열을 넣어도 '0' 으로 교정된다 (''는 필터를 거꾸로 켠다)",
    toWeeklyEnvelope({ BizUnit: BIZ, IsStop: '' }).IsStop === '0');
}
console.log('');

// ── 2. 기간 유틸 ───────────────────────────────────────────────────────────────
console.log('[2] 기간 계산');
{
  check('isYmd 판정', isYmd('20260729') && !isYmd('2026-07-29') && !isYmd('2026729'));
  check('rangeDays 하루 = 0 (고정 기대값)', rangeDays('20260729', '20260729') === 0);
  check('rangeDays 31일치 = 30 (고정 기대값)', rangeDays('20260701', '20260731') === 30);
  check('역방향은 음수', rangeDays('20260731', '20260701') === -30);
  check('MAX_RANGE_DAYS === 31 (고정 기대값)', MAX_RANGE_DAYS === 31, String(MAX_RANGE_DAYS));
  check('todayYmd 형식', isYmd(todayYmd()));
}
console.log('');

// ── 3. SP 결과 계약 + 앱 정렬 ──────────────────────────────────────────────────
console.log('[3] SP 결과 계약 (기본값 = 오늘 하루)');
{
  const s = Date.now();
  const r = await queryPbomWeekly(pool, { BizUnit: BIZ, SrartDate: TODAY, EndDate: TODAY });
  const ms = Date.now() - s;
  console.log(`  (실측 ${r.rows.length}/${r.totalRowCount}행 / ${r.columns.length}열 / ${ms}ms)`);

  check('행이 조회된다', r.totalRowCount > 0, `${r.totalRowCount}행`);
  check(`컬럼 40개 이상 (원본 그리드 40열)`, r.columns.length >= 40, `${r.columns.length}개`);
  for (const c of ['SerialNo', 'ItemNo', 'OrderQty', 'DelvInQty', 'RequestDate', 'RequestYN', 'LeadTime']) {
    check(`필수 컬럼 ${c}`, r.columns.includes(c));
  }
  // ★ 색상 판정에 쓰이는 RequestYN 은 원본에서 [HID]지만 **반드시 내려와야** 한다
  check('RequestYN 이 결과에 포함된다 (행 색상 경고의 판정 근거)', r.columns.includes('RequestYN'));
  // ★ POYN vs POYn 대소문자 함정 — lib 이 별칭을 만들어 준다
  check("POYn 별칭이 생성된다 (SP는 POYN, 그리드는 POYn — JS는 대소문자 구분)",
    r.rows.length === 0 || r.rows[0].POYn !== undefined);
  check(`행 상한 ${ROW_CAP} 이하로 잘린다`, r.rows.length <= ROW_CAP, `${r.rows.length}행`);
  check('truncated 가 총건수-상한 관계와 일치',
    r.truncated === (r.totalRowCount > ROW_CAP), `${r.totalRowCount}/${ROW_CAP}`);
}
console.log('');

// ── 4. 🔴 정렬 — 원본에 ORDER BY 가 없다 ──────────────────────────────────────
//   원본 SP 최종 SELECT 에 ORDER BY 가 아예 없어 2회 실행 시 91.9%(16,468중 15,136행)가 이동한다.
//   2003774 와 달리 **원본에 순서 의도가 없으므로** 앱 계층 정렬이 정당하다.
//   여기서 검증하는 것은 "원본과 같은 순서"가 아니라 **"우리 순서가 결정적인가"** 다.
console.log('[4] 앱 계층 정렬 결정성 (원본은 ORDER BY 없음)');
{
  const a = await queryPbomWeekly(pool, { BizUnit: BIZ, SrartDate: TODAY, EndDate: TODAY });
  const b = await queryPbomWeekly(pool, { BizUnit: BIZ, SrartDate: TODAY, EndDate: TODAY });
  const key = (o) => JSON.stringify(o.rows.map((r) => SORT_KEYS.map((k) => r[k])));
  check('동일 입력 2회의 행 순서가 같다 — 절단이 매번 다른 행을 자르지 않는다',
    key(a) === key(b), `${a.rows.length} vs ${b.rows.length}행`);
  check('정렬키 5종 (고정 기대값)',
    JSON.stringify(SORT_KEYS) === JSON.stringify(['SerialNo', 'PItemNo', 'ItemNo', 'BomOrderSeq', 'BomOrderSerl']),
    SORT_KEYS.join(','));
  // 정렬이 실제로 적용됐는가 — 첫 키가 비내림차순인지만 느슨하게 본다
  check('SerialNo 가 그룹으로 뭉쳐 있다(정렬 적용 흔적)',
    (() => { const seen = new Set(); let prev = null, breaks = 0;
      for (const r of a.rows) { const v = String(r.SerialNo ?? '');
        if (v !== prev) { if (seen.has(v)) breaks++; seen.add(v); prev = v; } }
      return breaks === 0; })());
}
console.log('');

// ── 5. API 가드 ────────────────────────────────────────────────────────────────
console.log('[5] API 가드');
{
  const get = async (qs) => (await (await fetch(`${BASE}/api/pbom-weekly/list${qs}`)).json());
  const cases = [
    ['정상(기본 = 오늘 하루)', `?bizUnit=${BIZ}`, 'ok'],
    ['10일 조회', `?bizUnit=${BIZ}&from=20260720&to=20260729`, 'ok'],
    [`${MAX_RANGE_DAYS}일 경계 — 통과`, `?bizUnit=${BIZ}&from=20260701&to=20260731`, 'ok'],
    ['61일 → 400 (기간 상한)', `?bizUnit=${BIZ}&from=20260601&to=20260731`, 'RANGE_TOO_WIDE'],
    ['기간 역방향 → 400', `?bizUnit=${BIZ}&from=20260729&to=20260701`, 'BAD_RANGE'],
    ['날짜 형식 오류 → 400', `?bizUnit=${BIZ}&from=2026-07-01&to=20260731`, 'BAD_DATE'],
    ['bizUnit 누락 → 400', `?from=${TODAY}&to=${TODAY}`, 'BAD_PARAM'],
    ['INT32 초과 → 400', `?bizUnit=2147483648`, 'BAD_PARAM'],
    ['전각 ＃ 호기 → 400', `?bizUnit=${BIZ}&serialNoFrom=%EF%BC%83`, 'SERIAL_INVALID'],
  ];
  for (const [label, qs, expect] of cases) {
    const j = await get(qs);
    const got = j.ok ? 'ok' : j.code;
    check(label, got === expect, `기대 ${expect} / 실제 ${got}`);
  }
  const j = await get(`?bizUnit=${BIZ}`);
  check('meta 에 totalRowCount/truncated/capN/rangeDays 가 있다',
    ['totalRowCount', 'truncated', 'capN', 'rangeDays'].every((k) => k in (j.meta ?? {})));
  check('기본 조회는 1일 범위 (원본 DefaultValue YMD~YMD)', j.meta?.rangeDays === 1, String(j.meta?.rangeDays));
  // 미지의 플래그 값은 원본 기본값을 유지해야 한다(조용히 뒤집히면 행수가 2.1배 된다)
  const base = await get(`?bizUnit=${BIZ}`);
  const weird = await get(`?bizUnit=${BIZ}&inOutCheckYN=xyz`);
  check('미지의 체크박스 값 → 원본 기본값 유지',
    base.ok && weird.ok && base.meta.totalRowCount === weird.meta.totalRowCount,
    `${base.meta?.totalRowCount} vs ${weird.meta?.totalRowCount}`);
}
console.log('');

// ── 6. 화면 표시 계약 ───────────────────────────────────────────────────────────
console.log('[6] 화면 표시 계약');
{
  const fs = await import('node:fs/promises');
  const src = await fs.readFile(new URL('../../pages/pbom-weekly/index.js', import.meta.url), 'utf8');
  const g = src.match(/GRID_COLS\s*=\s*\[([\s\S]*?)\n\];/);
  const keys = g ? [...g[1].matchAll(/key:\s*'([^']+)'/g)].map((x) => x[1]) : null;
  const hid = g ? [...g[1].matchAll(/key:\s*'([^']+)'[^}]*hid:\s*true/g)].map((x) => x[1]) : null;
  check('GRID_COLS 40열 (원본 _TCAPgmSheets 실측, 고정 기대값)', keys?.length === 40, `${keys?.length}`);
  // 원본 ControlKey='HID' 실측 9열 — 추측하지 않는다
  const HID_EXPECTED = ['OrderInfoSeq', 'BizUnit', 'ProdPlanSeq', 'SpecSeq', 'SpecSerl',
    'ModelSeq', 'BomOrderSeq', 'BomOrderSerl', 'RequestYN'];
  check('숨김 9열이 원본 HID 와 일치 (고정 기대값)',
    hid && hid.length === 9 && HID_EXPECTED.every((k) => hid.includes(k)),
    hid ? `${hid.length}개` : '-');
  check('기본 표시열 = 40 - 9 = 31열', keys && hid && keys.length - hid.length === 31);
  // ★ 행 색상 경고 — 이 화면의 핵심 재현 요소
  check('RequestYN 기반 행 색상 규칙이 화면에 있다 (원본 Lua 재현)',
    /RequestYN.*===\s*'1'.*alertRow/s.test(src) || /alertRow/.test(src));
  check('체크박스 5종이 화면에 있다', /CHECKS\s*=\s*\[/.test(src) &&
    ['inOutCheckYN', 'poYn', 'isStop', 'partYN', 'pdYn'].every((k) => src.includes(`'${k}'`)));
  check('타임아웃이 배선되어 있고 풀 전역(60s)보다 짧다',
    QUERY_TIMEOUT_MS > 0 && QUERY_TIMEOUT_MS < 60000, `${QUERY_TIMEOUT_MS}ms`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
await pool.close();
process.exit(fails.length ? 1 : 0);
