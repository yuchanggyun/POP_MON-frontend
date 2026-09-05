// lib/__smoke__/cpBoomFabContrast.test.mjs — CP 붐 제관 화면 CSS 의 대비(WCAG AA 4.5:1) 자동 대조.
// 디자인 리뷰 round0~5 에서 사람이 적은 대비값이 다섯 번 틀렸다(4.6 주장 → 실측 2.7 등). CSS 파일을 직접 읽어
// ① 한 블록에 hex color + hex background 가 함께 있는 모든 규칙(기계 수집) ② 배경을 상속하는 텍스트 토큰(명시 표)
// 의 대비를 계산한다. 같은 선택자가 여러 번 선언되면 마지막(캐스케이드 승자)을 쓴다(round5: 후행 오버라이드 거짓 통과 방지).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, '..', '..', 'pages', 'cp-boom-fab', 'CpBoomFab.module.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

/** 미디어 블록을 벗겨 낸 뒤 `selector { decls }` 를 순서대로 수집. 같은 선택자는 뒤가 앞을 덮는다(속성 단위 병합). */
function collectRules() {
  const flat = css.replace(/@media[^{]*\{([\s\S]*?)\}\s*\}/g, (m, inner) => inner + '}'); // 미디어 내부 규칙도 평면화
  const rules = new Map();
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(flat)) !== null) {
    const sel = m[1].trim().replace(/\s+/g, ' ');
    if (!sel || sel.startsWith('@')) continue;
    const decls = Object.fromEntries(
      m[2].split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
        const i = d.indexOf(':');
        return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
      }),
    );
    rules.set(sel, { ...(rules.get(sel) ?? {}), ...decls });
  }
  return rules;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
function luminance([r, g, b]) {
  const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(fg, bg) {
  const l1 = luminance(hexToRgb(fg));
  const l2 = luminance(hexToRgb(bg));
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;
const rules = collectRules();
const bgOf = (d) => d.background ?? d['background-color'];

// ① 기계 수집 — color 와 background 가 모두 hex 인 블록 전부
const auto = [...rules.entries()].filter(([, d]) => HEX.test(d.color ?? '') && HEX.test(bgOf(d) ?? ''));
test('기계 수집 대상이 비어 있지 않다(파서가 CSS 를 실제로 읽었다)', () => {
  assert.ok(auto.length >= 8, `수집 ${auto.length}건`);
});
for (const [sel, d] of auto) {
  test(`대비 AA(자동) — ${sel}: ${d.color} on ${bgOf(d)}`, () => {
    const r = contrast(d.color, bgOf(d));
    assert.ok(r >= AA, `${sel}: ${d.color} on ${bgOf(d)} = ${r.toFixed(2)}:1 < ${AA}:1`);
  });
}

// ② 배경 상속 토큰 — 렌더 위치의 실제 바탕색을 명시(흰 패널 #ffffff / 페이지 #eef1f6 / 잠긴 패널 배경)
const paneBg = '#ffffff';
const pageBg = '#eef1f6';
const lockedBg = bgOf(rules.get('.stepPaneLocked') ?? {}) ?? paneBg;
const inherited = [
  ['.empty', paneBg], ['.titleNote', paneBg], ['.infoValueEmpty', paneBg], ['.infoLabel', paneBg], ['.fieldLabel', paneBg],
  ['.resultTitle', paneBg], ['.grid td', paneBg], ['.grid th', bgOf(rules.get('.grid th') ?? {}) ?? paneBg],
  ['.pageTitle .pageSubtitle', pageBg], ['.pageBreadcrumb', pageBg], ['.faultTime', bgOf(rules.get('.faultBanner') ?? {}) ?? paneBg],
  ['.stepPaneLocked .empty', lockedBg], ['.stepPaneLocked .stepHeader', lockedBg],
  ['.infoValueError', paneBg], ['.scrollHint', paneBg],
  ['.stepPaneLocked .stepNumber', null], ['.stepNumber', null], // 흰 숫자 on 칩 배경
];
for (const [sel, bg] of inherited) {
  test(`대비 AA(상속 배경) — ${sel}`, () => {
    const d = rules.get(sel);
    assert.ok(d, `${sel} 규칙 없음 — 선택자가 바뀌었으면 이 표를 갱신하라`);
    const fg = bg === null ? '#ffffff' : d.color;
    const base = bg === null ? bgOf(d) : bg;
    assert.ok(HEX.test(fg ?? '') && HEX.test(base ?? ''), `${sel}: fg=${fg} bg=${base} (hex 아님)`);
    const r = contrast(fg, base);
    assert.ok(r >= AA, `${sel}: ${fg} on ${base} = ${r.toFixed(2)}:1 < ${AA}:1`);
  });
}

// ③ 커버리지 — hex color 를 가진 선택자 중 ①②가 다루지 않는 것은 반드시 아래 허용표에 이유와 함께 등재돼야 한다
//    (round6 M: 미커버 선택자가 무경고로 늘어나는 것을 막는다). 새 색 토큰을 추가하면 이 테스트가 먼저 묻는다.
const KNOWN_UNCOVERED = new Map([
  ['.pageTitle', '#151b26 on #eef1f6 — 19px 800 대제목, 14.6:1 (수동 확인)'],
  ['.pageBreadcrumb b', '#1660c9 on #eef1f6 — 5.4:1 (수동 확인)'],
  ['.stepHeader', '#1c2433 on 그라디언트(#fbfcfe~#f6f8fb) — 15:1 대 (수동 확인)'],
  ['.stepNumber', '① 상속표에서 흰 숫자 on 배경으로 검사'],
  ['.stepPaneLocked .stepNumber', '① 상속표에서 흰 숫자 on 배경으로 검사'],
  ['.toolBtn', '#3d4758 on #fff — 9.5:1 (수동 확인)'],
  ['.paneTitle', '#1c2433 on 그라디언트 — 15:1 대 (수동 확인)'],
  ['.infoValue', '#1c2433 on #fff — 15:1 (수동 확인)'],
  ['.loadingInline', '#1660c9 on #fff — 5.6:1 (수동 확인)'],
  ['.modelSelectRow label', '#5b6577 on #fff — 5.9:1 (수동 확인)'],
  ['.confirmInline', '#a22 on #fff — 7.3:1 (수동 확인)'],
  ['.stepPaneLocked .stepHeader', '① 상속표에서 잠긴 패널 배경으로 검사'],
]);
test('hex color 를 가진 모든 선택자가 ①자동/②상속표/③허용표 중 하나에 속한다', () => {
  const covered = new Set([...auto.map(([sel]) => sel), ...inherited.map(([sel]) => sel)]);
  const missing = [...rules.entries()]
    .filter(([sel, d]) => HEX.test(d.color ?? '') && !covered.has(sel) && !KNOWN_UNCOVERED.has(sel))
    .map(([sel, d]) => `${sel} (color ${d.color})`);
  assert.deepEqual(missing, [], `대비 미검사 선택자 — ②상속표에 배경을 적거나 ③허용표에 이유를 적어라: ${missing.join(' | ')}`);
});

// round7 M-3: 이 테스트는 hex 만 재판한다 — rgb()/이름색으로 적으면 검사를 빠져나가므로 color 값 형식 자체를 막는다.
test('모든 color 값은 hex 다(rgb()/이름색은 대비 검사를 우회하므로 금지)', () => {
  const bad = [...rules.entries()].filter(([, d]) => d.color && !HEX.test(d.color) && d.color !== 'inherit').map(([sel, d]) => `${sel}: ${d.color}`);
  assert.deepEqual(bad, [], `hex 가 아닌 color: ${bad.join(' | ')}`);
});

test('비활성 3종에 opacity 로 흐리는 선언이 없다(합성 대비를 예측 불가하게 만든다)', () => {
  for (const sel of ['.toolBtn:disabled', '.primaryBtn:disabled', '.dangerBtn:disabled']) {
    const op = rules.get(sel)?.opacity;
    assert.ok(op === undefined || op === '1', `${sel} opacity=${op}`);
  }
});
