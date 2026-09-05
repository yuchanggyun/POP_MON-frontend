// lib/__smoke__/cpBoomFabContrast.test.mjs — CP 붐 제관 화면 CSS 의 대비(WCAG AA 4.5:1) 자동 대조.
// 디자인 리뷰 round0~4 에서 사람이 적은 대비값이 네 번 연속 틀렸다(4.6 주장 → 실측 2.7 등). CSS 파일을 직접 읽어
// 비활성 버튼 3종·잠긴 번호칩·안내 문구의 전경/배경 쌍을 계산한다. 값을 바꾸면 이 테스트가 다시 재판한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, '..', '..', 'pages', 'cp-boom-fab', 'CpBoomFab.module.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** 선택자 블록에서 속성값 추출(없으면 null) */
function prop(selector, name) {
  // 줄 시작에 앵커 — '.stepNumber' 가 '.stepPaneLocked .stepNumber' 블록에 잘못 매칭되지 않게.
  const re = new RegExp(`(?:^|\\n)[ \\t]*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`);
  const m = css.match(re);
  if (!m) return null;
  const p = m[1].match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`));
  return p ? p[1].trim() : null;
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
const cases = [
  ['.toolBtn:disabled', prop('.toolBtn:disabled', 'color'), prop('.toolBtn:disabled', 'background')],
  ['.primaryBtn:disabled', prop('.primaryBtn:disabled', 'color'), prop('.primaryBtn:disabled', 'background')],
  ['.dangerBtn:disabled', prop('.dangerBtn:disabled', 'color'), prop('.dangerBtn:disabled', 'background')],
  ['.stepPaneLocked .stepNumber (흰 숫자)', '#ffffff', prop('.stepPaneLocked .stepNumber', 'background')],
  ['.stepNumber 활성 (흰 숫자)', '#ffffff', prop('.stepNumber', 'background')],
  ['.stepPaneLocked .empty on 잠긴 패널 배경', prop('.stepPaneLocked .empty', 'color'), prop('.stepPaneLocked', 'background')],
  ['.hint', prop('.hint', 'color'), prop('.hint', 'background')],
];

for (const [name, fg, bg] of cases) {
  test(`대비 AA — ${name}`, () => {
    assert.ok(fg && bg, `${name}: CSS 에서 전경/배경을 찾지 못함(fg=${fg}, bg=${bg}) — 선택자·속성 형식 확인`);
    assert.match(fg, /^#[0-9a-f]{3,6}$/i, `${name} 전경이 hex 가 아님: ${fg}`);
    assert.match(bg, /^#[0-9a-f]{3,6}$/i, `${name} 배경이 hex 가 아님: ${bg}`);
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= AA, `${name}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 < ${AA}:1`);
  });
}

test('비활성 3종에 opacity 로 흐리는 선언이 없다(합성 대비를 예측 불가하게 만든다)', () => {
  for (const sel of ['.toolBtn:disabled', '.primaryBtn:disabled', '.dangerBtn:disabled']) {
    const op = prop(sel, 'opacity');
    assert.ok(op === null || op === '1', `${sel} opacity=${op}`);
  }
});
