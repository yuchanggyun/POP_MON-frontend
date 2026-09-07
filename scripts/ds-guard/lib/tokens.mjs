/**
 * KSDS ds-guard — 토큰 파서
 *
 * 정본: frontend/styles/ks-tokens.css (설계서 §2.6)
 *
 * ⚠⚠ 이 파일은 조사에서 **실제로 발생한 두 오측**을 코드로 막는다.
 *   (근거: docs/design-system/SURVEY-APPLIED-STATE-20260908.md §1 · A-5 · A-7b)
 *
 *   ① 주석을 먼저 지우지 않으면 틀린다.
 *      globals.css:1 은 주석 안에 `var(--ks-*)` 라는 설명 문구를 갖고 있어
 *      `grep "var(--ks-"` 에 잡힌다. 그 파일은 토큰을 정의도 소비도 하지 않는다.
 *      → stripComments() 를 반드시 통과시킨다.
 *
 *   ② 줄 시작(^)으로 앵커를 걸면 틀린다.
 *      ks-tokens.css 는 `--ks-danger: …;  --ks-danger-soft: …;` 처럼 한 줄에
 *      2~4개를 선언한다. `^\s*--ks-` 로 세면 144종이 84종으로 보인다.
 *      → 줄 위치와 무관하게 `(--name)\s*:` 로 센다.
 */

import { readFileSync } from 'node:fs';

/** CSS 주석 제거. 문자열 리터럴 안의 `/*` 는 CSS 에서 유효하지 않으므로 고려하지 않는다. */
export function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * 커스텀 프로퍼티 선언을 추출한다.
 * @param {string} css   원본 CSS (주석 포함 가능 — 내부에서 제거한다)
 * @param {string} block 추출할 선택자. 기본 ':root'
 * @returns {Map<string,string>} 토큰명 → 원시값(미해석)
 */
export function parseDeclarations(css, block = ':root') {
  const body = stripComments(css);
  // 해당 선택자의 블록만 잘라낸다. 중첩이 없는 평범한 CSS 전제(ks-tokens.css 는 평면이다).
  const re = new RegExp(escapeRe(block) + '\\s*\\{([\\s\\S]*?)\\n\\}', 'm');
  const m = body.match(re);
  if (!m) throw new Error(`block not found: ${block}`);
  const out = new Map();
  // 줄 위치 무관. 값은 다음 `;` 또는 블록 끝까지.
  for (const d of m[1].matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;]+)(?:;|$)/g)) {
    out.set(d[1], d[2].trim());
  }
  return out;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * var() 별칭을 재귀 해석한다. 예: --ks-ink-faint: var(--ks-ink-muted) → #5c6675
 * 순환 참조는 예외로 끊는다.
 */
export function resolve(map, name, seen = new Set()) {
  if (!map.has(name)) throw new Error(`unknown token: ${name}`);
  if (seen.has(name)) throw new Error(`circular token reference: ${[...seen, name].join(' → ')}`);
  const raw = map.get(name);
  const v = raw.match(/^var\(\s*(--[a-zA-Z0-9-]+)\s*(?:,[\s\S]*)?\)$/);
  if (!v) return raw;
  return resolve(map, v[1], new Set([...seen, name]));
}

/** 색 토큰만 해석해 hex 로 돌려준다. hex 가 아니면(예: rgba·폰트스택) null. */
export function resolveHex(map, name) {
  const v = resolve(map, name);
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : null;
}

/** 정본 토큰 파일을 읽어 파싱한다. */
export function loadTokens(path) {
  const css = readFileSync(path, 'utf8');
  const root = parseDeclarations(css, ':root');
  const ks = [...root.keys()].filter((k) => k.startsWith('--ks-'));
  const erp = [...root.keys()].filter((k) => k.startsWith('--erp-'));
  return { css, root, ks, erp, count: root.size };
}

/**
 * 파일이 KSDS 토큰을 **소비**하는지 판정한다(정의·주석 제외).
 * 이것이 「적용됨」의 유일한 판정식이다.
 */
export function countConsumption(src) {
  const body = stripComments(src).replace(/^\s*\/\/.*$/gm, '');
  return (body.match(/var\(\s*--(?:ks|erp)-/g) || []).length;
}

/** 파일의 하드코딩 hex 를 센다(주석 제외). G1 가드레일용. */
export function countHardcodedHex(src) {
  const body = stripComments(src).replace(/^\s*\/\/.*$/gm, '');
  const hits = body.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  return { total: hits.length, unique: new Set(hits.map((h) => h.toLowerCase())).size, hits };
}
