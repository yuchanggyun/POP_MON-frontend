// READ-ONLY 회귀 테스트: BOMHub 구매입고현황(2003774) **웹 API 좁힘 가드** 기대값 검증.
// 실행: node lib/__smoke__/bomHubDelvIn.narrow.mjs                (frontend/ 에서, 서버가 :3000 에 떠 있어야 함)
//       BASE=http://localhost:3220 node lib/__smoke__/bomHubDelvIn.narrow.mjs   ← 포트 지정
//
// ─── 2026-07-28 R04 재작성 (R02 QA 지적8) ────────────────────────────────────────
// 이전 판은 `queryDelvIn()` 을 **직접** 불러 행수를 찍기만 했다. 두 가지가 잘못이었다:
//   (1) assert 0건 — 회귀를 잡지 못한다.
//   (2) SP 를 직접 부르므로 **정작 검증 대상인 API 가드를 통과하지 않는다.**
//       가드가 통째로 사라져도 이 스크립트는 초록불이었다. 그래서 HTTP 로 API 를 때리도록 바꿨다.
//
// 여기서 검증하는 것은 "행수"가 아니라 **가드의 판정**이다.
// 좁힘 가드는 4번 뚫렸으므로(SpecSeq → '#' → '0' → 전각 '＃'), 뚫렸던 입력을 전부 회귀 케이스로 박아둔다.
const BASE = process.env.BASE || 'http://localhost:3000';
const URL_ = (qs) => `${BASE}/api/bom-hub-delvin/list?bizUnit=2${qs}`;

let pass = 0;
const fails = [];

/** @param {string} label @param {string} qs @param {'ok'|string} expect 'ok' 또는 기대 error code */
async function expectCase(label, qs, expect) {
  const t = Date.now();
  let got, detail = '';
  try {
    const r = await fetch(URL_(qs));
    const j = await r.json();
    got = j.ok ? 'ok' : j.code;
    detail = j.ok ? `${j.meta.rowCount}행` : String(j.error ?? '').slice(0, 60);
  } catch (e) {
    got = 'FETCH_ERROR';
    detail = e.message;
  }
  const ms = Date.now() - t;
  const good = got === expect;
  if (good) { pass++; console.log(`  PASS  ${label.padEnd(34)} → ${got} (${ms}ms) ${detail}`); }
  else { fails.push(`${label}: 기대 ${expect} / 실제 ${got} — ${detail}`);
         console.log(`  FAIL  ${label.padEnd(34)} → 기대 ${expect} / 실제 ${got} (${ms}ms) ${detail}`); }
}

console.log('대상:', BASE);
console.log('');

// ── A. 과거에 가드를 뚫었던 입력 — 전부 차단되어야 한다 ─────────────────────────────
console.log('[A] 과거 우회 입력 (전건 차단 기대)');
await expectCase('사업부문만',            '',                                        'TOO_BROAD');
await expectCase('사양구조만(22.3만행)',  '&specSeq=2002041',                         'TOO_BROAD');
await expectCase("반각 '#'",              '&serialNoFrom=%23&serialNoTo=%23',         'TOO_BROAD');
await expectCase("전각 '＃'(U+FF03)",     '&serialNoFrom=%EF%BC%83&serialNoTo=%EF%BC%83', 'TOO_BROAD');
await expectCase('From 만 (하한만)',      '&serialNoFrom=0',                          'TOO_BROAD');
await expectCase('공백',                  '&serialNoFrom=%20&serialNoTo=%20',         'TOO_BROAD');
await expectCase('% 와일드카드',          '&serialNoFrom=%25&serialNoTo=%25',         'TOO_BROAD');
console.log('');

// ── B. 형식은 멀쩡하나 선택도가 없는 범위 — DB 실측으로 차단 (R02 지적5) ──────────────
console.log('[B] 광역 범위 (선택도 판정으로 차단 기대)');
await expectCase("'0' ~ 'z'",             '&serialNoFrom=0&serialNoTo=z',             'TOO_BROAD');
await expectCase("'0' ~ '9999'",          '&serialNoFrom=0&serialNoTo=9999',          'TOO_BROAD');
await expectCase("'0' ~ 'zzzz'",          '&serialNoFrom=0&serialNoTo=zzzz',          'TOO_BROAD');
console.log('');

// ── C. 존재하지 않는 호기 — 오타 안내 ───────────────────────────────────────────────
console.log('[C] 없는 호기');
await expectCase('존재하지 않는 호기',    '&serialNoFrom=ZZZZ9&serialNoTo=ZZZZ9',     'NO_SERIAL');
console.log('');

// ── C2. 정수 경계 — R04 QA Critical (다섯 번째 우회) ─────────────────────────────────
//   modelSeq=2147483648 은 JS 에선 유효한 양의 정수라 앱이 "기종 지정됨"으로 보고 선택도 검사를
//   건너뛰었고, SP 의 OPENXML 은 INT 변환에 실패해 NULL→ISNULL(,0)→**기종 필터 해제**가 됐다.
//   결과: HTTP 200 / 20,000행 / 13.2초 / 기종 19종 혼입. 앱 판정과 DB 판정이 갈린 전형적 사례다.
console.log('[C2] 정수 경계 (INT32 초과 → 필터 무력화 방지)');
await expectCase('modelSeq = 2^31 (INT 초과)',  '&modelSeq=2147483648',                 'BAD_PARAM');
await expectCase('modelSeq 초대형',             '&modelSeq=99999999999',                'BAD_PARAM');
await expectCase('specSeq = 2^31',              '&specSeq=2147483648&serialNoFrom=2026_001&serialNoTo=2026_001', 'BAD_PARAM');
await expectCase('modelSeq 음수',               '&modelSeq=-5',                         'BAD_PARAM');
await expectCase('modelSeq 비정수',             '&modelSeq=abc',                        'BAD_PARAM');
await expectCase('modelSeq 지수표기',           '&modelSeq=1e10',                       'BAD_PARAM');
// INT32 최대값은 **유효한 입력**이다. 존재하지 않는 기종이라 SP가 0행을 주는 것이 정상 —
// 여기서 400 이 나오면 경계를 한 칸 잘못 잡은 것이다(off-by-one 감지용 케이스).
await expectCase('modelSeq = INT32 최대(유효)', '&modelSeq=2147483647',                 'ok');
console.log('');

// ── C3. 선택도 판정의 일관성 — R04 QA H-2 (과잉 차단) ────────────────────────────────
//   판정이 출하완료제외 상태를 반영하던 때는 같은 범위가 5호기 ↔ 100호기로 흔들려,
//   범위를 바꾸지 않았는데 "너무 넓다"는 오류가 났다. 판정은 조회 옵션과 무관해야 한다.
console.log('[C3] 선택도 판정 일관성 (조회 옵션과 무관)');
await expectCase('0001~0132 기본',              '&serialNoFrom=0001&serialNoTo=0132',              'TOO_BROAD');
await expectCase('0001~0132 + 제외해제',        '&serialNoFrom=0001&serialNoTo=0132&inOutCheckYN=0', 'TOO_BROAD');
await expectCase('정확1건 기본',                '&serialNoFrom=2026_001&serialNoTo=2026_001',      'ok');
await expectCase('정확1건 + 제외해제',          '&serialNoFrom=2026_001&serialNoTo=2026_001&inOutCheckYN=0', 'ok');
console.log('');

// ── D. 정상 입력 — 통과해야 한다(가드를 조이다 실사용을 막지 않았는지) ───────────────
console.log('[D] 정상 입력 (통과 기대)');
await expectCase('기종 ERL18C',           '&modelSeq=20014121',                       'ok');
await expectCase('기종 ERL53C(최대규모)', '&modelSeq=20013825',                       'ok');
await expectCase('호기 정확 1건',         '&serialNoFrom=2026_001&serialNoTo=2026_001', 'ok');
await expectCase('기종 + 사양구조',       '&modelSeq=20014121&specSeq=2002041',       'ok');
await expectCase('출하완료제외 해제',     '&modelSeq=20014121&inOutCheckYN=0',        'ok');
console.log('');

// ── E. 원본 기본값 (지적7) — 파라미터 생략 시 원본 DefaultValue='1' 이 적용되는가 ──────
console.log('[E] 원본 기본값 적용');
{
  const get = async (qs) => (await (await fetch(URL_(qs))).json());
  const omit = await get('&modelSeq=20014121');
  const on   = await get('&modelSeq=20014121&inOutCheckYN=1');
  const off  = await get('&modelSeq=20014121&inOutCheckYN=0');
  const ok1 = omit.ok && on.ok && omit.meta.rowCount === on.meta.rowCount;
  const ok2 = off.ok && off.meta.rowCount > on.meta.rowCount;
  if (ok1) { pass++; console.log(`  PASS  생략 = inOutCheckYN:1 (원본 기본값)  ${omit.meta.rowCount}행`); }
  else { fails.push('생략 시 원본 기본값(1) 미적용'); console.log(`  FAIL  생략 ${omit.meta?.rowCount} vs ON ${on.meta?.rowCount}`); }
  if (ok2) { pass++; console.log(`  PASS  해제(0)가 실제로 반영된다  ${off.meta.rowCount}행 > ${on.meta.rowCount}행`); }
  else { fails.push('inOutCheckYN=0 이 반영되지 않음'); console.log(`  FAIL  OFF ${off.meta?.rowCount} vs ON ${on.meta?.rowCount}`); }
}
console.log('');

// ── E2. 플래그 토큰 해석 — R04 QA (HTML 체크박스 표준값 'on' 이 '해제'로 뒤집혔다) ─────
//   이전 구현은 `'1'|'true'|'y'` 만 참으로 보고 **나머지 전부를 거짓**으로 떨어뜨렸다.
//   그래서 브라우저가 그대로 보내는 `on` 이 오면 조용히 '출하완료제외 해제'가 됐다(18,727행).
//   현재는 참/거짓을 양쪽 다 명시하고, **어느 쪽도 아니면 원본 기본값**으로 되돌린다.
console.log('[E2] 플래그 토큰 해석');
{
  const get = async (v) => (await (await fetch(URL_(`&modelSeq=20014121&inOutCheckYN=${v}`))).json());
  const base = await get('1');
  const offN = await get('0');
  const c = (label, cond, d = '') => { if (cond) { pass++; console.log(`  PASS  ${label} ${d}`); }
    else { fails.push(label); console.log(`  FAIL  ${label} ${d}`); } };
  for (const v of ['on', 'true', 'y', 'yes', 't', 'ON']) {
    const r = await get(v);
    c(`'${v}' → 참(체크)로 해석`, r.ok && r.meta.rowCount === base.meta.rowCount, `${r.meta?.rowCount}행`);
  }
  for (const v of ['off', 'false', 'n', 'no', 'f']) {
    const r = await get(v);
    c(`'${v}' → 거짓(해제)로 해석`, r.ok && r.meta.rowCount === offN.meta.rowCount, `${r.meta?.rowCount}행`);
  }
  // 모르는 값은 임의 방향으로 해석하지 않고 원본 기본값('1')을 유지해야 한다.
  for (const v of ['xyz', '', '2']) {
    const r = await get(v);
    c(`'${v}'(미지의 값) → 원본 기본값 유지`, r.ok && r.meta.rowCount === base.meta.rowCount, `${r.meta?.rowCount}행`);
  }
}
console.log('');

// ── F. 응답 계약 — atCap/capN 이 있고 없는 숫자를 지어내지 않는가 (지적6) ────────────
console.log('[F] 응답 계약');
{
  const j = await (await fetch(URL_('&modelSeq=20013825'))).json();
  const m = j.meta ?? {};
  const c = (label, cond, d = '') => { if (cond) { pass++; console.log(`  PASS  ${label} ${d}`); }
    else { fails.push(label); console.log(`  FAIL  ${label} ${d}`); } };
  c('meta.atCap 존재', typeof m.atCap === 'boolean', `atCap=${m.atCap}`);
  c('meta.capN 존재', Number.isInteger(m.capN), `capN=${m.capN}`);
  c('totalRowCount 를 지어내지 않는다', !('totalRowCount' in m));
  c('atCap 이 rowCount-capN 관계와 일치', m.atCap === (m.rowCount >= m.capN), `${m.rowCount}/${m.capN}`);
  c('meta.columns 23개', Array.isArray(m.columns) && m.columns.length === 23, `${m.columns?.length}개`);
}
console.log('');

console.log('─'.repeat(60));
console.log(`PASS ${pass} / FAIL ${fails.length}`);
if (fails.length) fails.forEach((f) => console.log('  ✗ ' + f));
process.exit(fails.length ? 1 : 0);
