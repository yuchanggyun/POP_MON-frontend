/**
 * KSDS ds-guard — 색 계산 (WCAG 2.x 상대휘도·대비비)
 *
 * 근거: WCAG 2.2 §1.4.3 / §1.4.11, 정의는 W3C "relative luminance" 및 "contrast ratio".
 * 교차검증: docs/design-system/mockups/oklch_tool.py (설계서 §0 근거표 E-10·E-28 이 쓴 도구)
 *
 * ⚠ 이 파일은 색만 다룬다. 토큰 해석은 tokens.mjs, 판정은 contrast.mjs 가 한다.
 */

/** '#rgb' | '#rrggbb' | '#rrggbbaa' → [r,g,b] 0-255. 알파는 무시(불투명 합성 전제). */
export function parseHex(hex) {
  if (typeof hex !== 'string') throw new TypeError(`hex must be string, got ${typeof hex}`);
  const s = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]+$/.test(s)) throw new Error(`invalid hex: ${hex}`);
  if (s.length === 3) return [...s].map((c) => parseInt(c + c, 16));
  if (s.length === 6 || s.length === 8) {
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  }
  throw new Error(`unsupported hex length (${s.length}): ${hex}`);
}

/** 단일 채널 선형화 — WCAG 정의 그대로. */
function linearize(c8) {
  const c = c8 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** 상대휘도 L (0=검정 … 1=흰색). */
export function luminance(hex) {
  const [r, g, b] = parseHex(hex).map(linearize);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * 대비비 (1.0 ~ 21.0). 인자 순서 무관 — 밝은 쪽이 자동으로 분자가 된다.
 * ⚠ 반올림하지 않는다. 임계 근처(예: --ks-line-control 3.0813)에서 반올림하면
 *    판정이 뒤집힌다(설계서 U-18: 여유 2.71%).
 */
export function contrast(hexA, hexB) {
  const a = luminance(hexA);
  const b = luminance(hexB);
  const [hi, lo] = a >= b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** 표시용 — 소수 2자리. 판정에는 쓰지 마라(위 경고). */
export const fmt = (n) => n.toFixed(2);

/** 자기검정 — 알려진 값으로 구현이 맞는지 확인한다. 실패 시 throw. */
export function selfTest() {
  const cases = [
    ['#000000', '#ffffff', 21.0],
    ['#ffffff', '#ffffff', 1.0],
    ['#18202b', '#ffffff', 16.4], // --ks-ink on --ks-surface (설계서 §2.3.2)
    ['#18202b', '#dce7f3', 13.1], // --ks-ink on --erp-grid-head-bg (13표면 최저)
    ['#5c6675', '#ffffff', 5.81], // --ks-ink-muted on --ks-surface
    ['#78838f', '#dce7f3', 3.08], // --ks-line-control 최저 (E-28: 3.0813)
    ['#0000FF', '#7187EA', 2.6], // --erp-complete-fore on --erp-done (음성 케이스)
  ];
  const bad = [];
  for (const [a, b, want] of cases) {
    const got = contrast(a, b);
    if (Math.abs(got - want) > 0.005) bad.push(`${a} vs ${b}: got ${got.toFixed(4)}, want ~${want}`);
  }
  if (bad.length) throw new Error('color.mjs selfTest FAILED:\n  ' + bad.join('\n  '));
  return cases.length;
}
