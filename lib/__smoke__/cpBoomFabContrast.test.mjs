// lib/__smoke__/cpBoomFabContrast.test.mjs — CP 붐 제관 화면 CSS 의 KSDS 준수·대비(WCAG AA 4.5:1) 자동 대조.
// [2026-09-06 KSDS] 화면 CSS 는 var(--ks-*) 만 쓴다(§7 G1). 이 테스트는 frontend/styles/ks-tokens.css 의 :root 를 읽어
// var() 체인을 해석한 뒤 ① 한 블록에 color+background 가 함께 있는 규칙 전부(기계 수집) ② 배경을 상속하는 텍스트 토큰
// (명시 표) 의 대비를 계산한다. 같은 선택자가 여러 번 선언되면 마지막(캐스케이드 승자)을 쓴다.
// 가드레일: G1 hex 0건 · G2 px/rem 폰트 크기 0건 · G3 z-index/border-radius/outline-offset 리터럴 0건 · outline:none 0건(E-26).
// 배경: 디자인 리뷰 round0~5 에서 사람이 적은 대비값이 다섯 번 틀렸다 — 값은 사람이 적지 않고 이 테스트가 재판한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = stripComments(readFileSync(path.join(here, '..', '..', 'pages', 'cp-boom-fab', 'CpBoomFab.module.css'), 'utf8'));
const tokensCss = stripComments(readFileSync(path.join(here, '..', '..', 'styles', 'ks-tokens.css'), 'utf8'));

const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

/** 미디어 블록을 벗겨 낸 뒤 `selector { decls }` 를 순서대로 수집. 같은 선택자는 뒤가 앞을 덮는다(속성 단위 병합). */
function collectRules(src) {
  const flat = src.replace(/@media[^{]*\{([\s\S]*?)\}\s*\}/g, (m, inner) => inner + '}');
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

// ks-tokens.css :root(desk 기본값) — 프로필([data-density]) 블록은 제외
const tokenRoot = collectRules(tokensCss).get(':root') ?? {};
/** var(--x) / var(--x, fallback) 체인을 끝까지 해석한다. 해석 불가면 원문 반환. */
export function resolve(value, depth = 0) {
  if (typeof value !== 'string' || depth > 10) return value;
  return value.replace(/var\((--[a-z0-9-]+)(?:\s*,\s*([^)]*))?\)/gi, (m, name, fb) => {
    const v = tokenRoot[name];
    return v !== undefined ? resolve(v, depth + 1) : (fb !== undefined ? resolve(fb, depth + 1) : m);
  });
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
const rules = collectRules(css);
const bgOf = (d) => d.background ?? d['background-color'];
const R = (v) => resolve(v);
const isHex = (v) => HEX.test(R(v) ?? '');
const DISABLED = new Set(['.toolBtn:disabled', '.primaryBtn:disabled', '.dangerBtn:disabled']);

test('토큰 파일이 읽혔고 핵심 토큰이 hex 로 해석된다', () => {
  for (const t of ['--ks-ink', '--ks-surface', '--ks-ci-ink', '--ks-ink-faint', '--ks-danger-soft']) {
    assert.ok(HEX.test(resolve(`var(${t})`)), `${t} → ${resolve(`var(${t})`)}`);
  }
});

// ① 기계 수집 — color 와 background 가 모두 (해석 후) hex 인 블록 전부. 비활성 3종은 WCAG 1.4.3 예외(opacity 규칙으로 별도 검사).
const auto = [...rules.entries()].filter(([sel, d]) => !DISABLED.has(sel) && isHex(d.color) && isHex(bgOf(d)));
test('기계 수집 대상이 비어 있지 않다(파서가 CSS 를 실제로 읽었다)', () => {
  assert.ok(auto.length >= 8, `수집 ${auto.length}건`);
});
for (const [sel, d] of auto) {
  test(`대비 AA(자동) — ${sel}: ${d.color} on ${bgOf(d)}`, () => {
    const r = contrast(R(d.color), R(bgOf(d)));
    assert.ok(r >= AA, `${sel}: ${R(d.color)} on ${R(bgOf(d))} = ${r.toFixed(2)}:1 < ${AA}:1`);
  });
}

// ② 배경 상속 토큰 — 렌더 위치의 실제 바탕색(토큰)을 명시
const surface = 'var(--ks-surface)';
const page = 'var(--ks-bg)';
const inherited = [
  ['.empty', surface], ['.titleNote', surface], ['.infoValueEmpty', surface], ['.infoLabel', surface], ['.fieldLabel', surface],
  ['.resultTitle', surface], ['.grid td', surface], ['.grid td', 'var(--ks-surface-2)'], ['.grid td', 'var(--ks-ci-soft)'],
  ['.grid th', bgOf(rules.get('.grid th') ?? {})],
  ['.pageTitle', page], ['.pageTitle .pageSubtitle', page], ['.pageBreadcrumb', page], ['.pageBreadcrumb b', page],
  ['.faultTime', bgOf(rules.get('.faultBanner') ?? {})],
  ['.empty', bgOf(rules.get('.stepPaneLocked') ?? {})], // 잠긴 패널 안의 빈 상태 문구(색은 .empty 상속)
  ['.dangerBtn', surface], // 아웃라인 danger — 배경은 composes(toolBtn) 상속
  ['.stepHeader', bgOf(rules.get('.stepHeader') ?? {})], ['.stepHeader', bgOf(rules.get('.stepPaneLocked .stepHeader') ?? {})],
  ['.infoValueError', surface], ['.infoValue', surface], ['.scrollHint', surface], ['.loadingInline', surface],
  ['.modelSelectRow label', surface], ['.confirmInline', surface], ['.paneTitle', bgOf(rules.get('.paneTitle') ?? {})],
  ['.stepPaneLocked .stepNumber', null], ['.stepNumber', null], // 흰 숫자 on 칩 배경
];
for (const [sel, bg] of inherited) {
  test(`대비 AA(상속 배경) — ${sel} on ${bg ?? '(자기 배경)'}`, () => {
    const d = rules.get(sel);
    assert.ok(d, `${sel} 규칙 없음 — 선택자가 바뀌었으면 이 표를 갱신하라`);
    const fg = R(bg === null ? 'var(--ks-on-ci)' : d.color);
    const base = R(bg === null ? bgOf(d) : bg);
    assert.ok(HEX.test(fg ?? '') && HEX.test(base ?? ''), `${sel}: fg=${fg} bg=${base} (hex 로 해석 안 됨)`);
    const r = contrast(fg, base);
    assert.ok(r >= AA, `${sel}: ${fg} on ${base} = ${r.toFixed(2)}:1 < ${AA}:1`);
  });
}

// ③ 커버리지 — color 를 가진 선택자 전부가 ①/②/허용표 중 하나에 속해야 한다(미커버 무경고 차단)
const KNOWN_UNCOVERED = new Map([
  ['.shell', '--ks-ink on --ks-bg — 페이지 루트, ② .pageTitle 등이 같은 쌍을 검사'],
  ['.toolBtn:disabled', 'WCAG 1.4.3 비활성 컨트롤 예외 — §4.3 opacity .45 규칙 테스트로 대신 검사'],
  ['.primaryBtn:disabled', '동상'], ['.dangerBtn:disabled', '동상'],
]);
test('color 를 가진 모든 선택자가 ①자동/②상속표/③허용표 중 하나에 속한다', () => {
  const covered = new Set([...auto.map(([sel]) => sel), ...inherited.map(([sel]) => sel)]);
  const missing = [...rules.entries()]
    .filter(([sel, d]) => d.color && d.color !== 'inherit' && !covered.has(sel) && !KNOWN_UNCOVERED.has(sel))
    .map(([sel, d]) => `${sel} (color ${d.color})`);
  assert.deepEqual(missing, [], `대비 미검사 선택자 — ②상속표에 배경을 적거나 ③허용표에 이유를 적어라: ${missing.join(' | ')}`);
});

// ④ KSDS 상태 규칙 §4.3 — 비활성 = opacity .45 + not-allowed
test('비활성은 §4.3 규칙(opacity .45 · cursor not-allowed) — toolBtn 이 정본, primary/danger 는 composes 로 상속(별도 덮어쓰기 금지)', () => {
  const d = rules.get('.toolBtn:disabled');
  assert.ok(d, '.toolBtn:disabled 규칙 없음');
  assert.equal(d.opacity, '.45', `opacity=${d.opacity}`);
  assert.equal(d.cursor, 'not-allowed', `cursor=${d.cursor}`);
  for (const sel of ['.primaryBtn:disabled', '.dangerBtn:disabled']) {
    const o = rules.get(sel);
    assert.ok(!o || (o.opacity === undefined || o.opacity === '.45'), `${sel} 가 opacity 를 덮어쓴다: ${o?.opacity}`);
  }
});

// ⑤ 가드레일 G1/G2/G3 + E-26 — 화면 CSS 원문(주석 제거본) 대상
test('G1 — 하드코딩 hex 0건(전부 var(--ks-*))', () => {
  const hits = css.match(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) ?? [];
  assert.deepEqual(hits, [], `hex 리터럴: ${hits.join(', ')}`);
});
test('G2 — px/rem/em 폰트 크기 리터럴 0건', () => {
  const hits = css.match(/font-size:\s*[0-9.]+(px|rem|em)/g) ?? [];
  assert.deepEqual(hits, [], hits.join(', '));
});
test('G3 — z-index/border-radius/outline-offset 리터럴 0건', () => {
  const hits = [
    ...(css.match(/z-index:\s*[0-9]+/g) ?? []),
    ...(css.match(/border-radius:\s*[0-9]+px/g) ?? []),
    ...(css.match(/outline-offset:\s*[0-9]/g) ?? []),
  ];
  assert.deepEqual(hits, [], hits.join(', '));
});
test('E-26 — outline:none 억제 0건(포커스 2중선은 ks-tokens.css 전역 블록)', () => {
  const hits = css.match(/outline:\s*none/g) ?? [];
  assert.deepEqual(hits, [], hits.join(', '));
});
test('색 값은 var(--ks-*) 또는 inherit/transparent 만(리터럴 색 금지)', () => {
  const bad = [];
  for (const [sel, d] of rules) {
    for (const k of ['color', 'background', 'background-color', 'border-color', 'outline-color']) {
      const v = d[k];
      if (!v) continue;
      const stripped = v.replace(/var\(--ks-[a-z0-9-]+(?:\s*,\s*[^)]*)?\)/gi, '').replace(/linear-gradient|calc|\(|\)|,|deg|\d|\s|\./g, '');
      if (stripped && !['inherit', 'transparent', 'none', 'currentColor', 'solid', 'dashed'].includes(stripped)) bad.push(`${sel} ${k}: ${v}`);
    }
  }
  assert.deepEqual(bad, [], bad.join(' | '));
});
