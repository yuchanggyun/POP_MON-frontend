#!/usr/bin/env node
/**
 * KSDS ds-guard — hover 흡수 탐지
 *
 *   node frontend/scripts/ds-guard/hover-collapse.mjs [경로...] [--json]
 *
 * ★ 이 검사가 존재하는 이유 — 2026-09-07 첫 적용에서 실제로 나간 결함이다.
 *
 *   색을 hex → 토큰으로 **일괄** 치환하면 기본 상태와 `:hover` 가 같은 토큰으로 흡수돼
 *   hover 가 사라진다. 실측 3건: `btnPrimary #2b6cb0→#3182ce` · `btnWarning #ed8936→#dd6b20`
 *   · `retryBtn #c53030→#e53e3e` 가 각각 `--ks-info`/`--ks-warn`/`--ks-danger` 하나로 뭉쳐
 *   눌러도 아무 반응이 없어졌다.
 *
 *   ⚠ **빌드·타입·테스트·hex 0건이 전부 통과한다. 정적 색 검사로는 절대 안 잡힌다.**
 *      잡으려면 "기본 규칙과 상태 규칙의 값이 같은가" 를 물어야 한다 — 그게 이 파일이다.
 *
 *   복구는 새 색이 아니라 KSDS §4.3 색 8% 오버레이로 한다.
 *
 * exit 0 = 흡수 0건 / exit 1 = 흡수 발견
 */

import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { stripComments } from './lib/tokens.mjs';

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const roots = argv.filter((a) => !a.startsWith('--'));

const PATTERNS = roots.length
  ? roots
  : ['pages/**/*.module.css', 'styles/*.css', 'POPNEW/pop-monitoring-frontend/app/**/*.css'];

/** 상태 의사클래스 — 이 중 하나가 붙으면 "상태 규칙"이다. */
const STATE = /:(hover|active|focus|focus-visible|checked|disabled)\b/;
/** 상태를 지운 기본 선택자. `:not(:disabled)` 같은 한정자도 함께 지운다. */
const baseOf = (sel) =>
  sel
    .replace(/:not\([^()]*\)/g, '')
    .replace(/:(hover|active|focus|focus-visible|checked|disabled)\b/g, '')
    .trim();
/** 비교 대상 속성 — 시각적으로 "반응"을 만드는 것들 */
const VISUAL = ['color', 'background', 'background-color', 'border-color', 'outline-color', 'box-shadow', 'opacity', 'filter'];

function parseRules(css) {
  const body = stripComments(css);
  const rules = [];
  // @media 등 중첩 블록은 내용만 남기고 헤더를 지운다(선택자 대조가 목적이라 충분하다)
  const flat = body.replace(/@[a-zA-Z-]+[^{]*\{/g, '{');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(flat))) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@')) continue;
    const decls = new Map();
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1).trim();
      if (prop && val) decls.set(prop, val.replace(/\s+/g, ' '));
    }
    if (decls.size) rules.push({ sel, decls });
  }
  return rules;
}

const norm = (v) => v.toLowerCase().replace(/\s+/g, ' ').replace(/;+$/, '').trim();

function scanFile(path) {
  const rules = parseRules(readFileSync(path, 'utf8'));
  // 기본 선택자별로 선언을 합친다(같은 선택자가 여러 번 나오면 뒤가 이긴다)
  const base = new Map();
  for (const r of rules) {
    if (STATE.test(r.sel)) continue;
    const cur = base.get(r.sel) ?? new Map();
    for (const [k, v] of r.decls) cur.set(k, v);
    base.set(r.sel, cur);
  }
  const findings = [];
  for (const r of rules) {
    if (!STATE.test(r.sel)) continue;
    for (const sub of r.sel.split(',')) {
      const s = sub.trim();
      if (!STATE.test(s)) continue;
      const b = base.get(baseOf(s));
      if (!b) continue;

      // ★ 판정: 상태 규칙이 **시각적 차이를 하나도 만들지 않을 때만** 흡수다.
      //   `:disabled{color:#fff; background:#b9cdec; opacity:.75}` 처럼 color 만 같고
      //   나머지가 바뀌면 반응은 보인다 — 이것을 흡수로 세면 오탐이고, 오탐이 나오는
      //   검사기는 무시당한다(실측 1건에서 확인해 규칙을 좁혔다).
      const visual = VISUAL.filter((p) => r.decls.has(p));
      if (!visual.length) continue;
      const changed = visual.filter((p) => !b.has(p) || norm(r.decls.get(p)) !== norm(b.get(p)));
      if (changed.length) continue; // 하나라도 바뀌면 흡수 아님

      findings.push({
        file: path,
        selector: s,
        base: baseOf(s),
        props: visual.map((p) => `${p}: ${r.decls.get(p)}`),
      });
    }
  }
  return findings;
}

// ── 실행 ────────────────────────────────────────────────────────────────────
let files = [];
for (const p of PATTERNS) {
  try { files.push(...globSync(p, { cwd: process.cwd() })); } catch { /* 패턴 미지원 노드 */ }
}
files = [...new Set(files)].filter((f) => f.endsWith('.css'));

const all = [];
for (const f of files) {
  try { all.push(...scanFile(f)); } catch (e) { console.error(`  ! 파싱 실패 ${f}: ${e.message}`); }
}

if (asJson) {
  console.log(JSON.stringify({ files: files.length, findings: all }, null, 2));
} else {
  console.log(`KSDS hover 흡수 검사 — CSS ${files.length}파일`);
  if (!all.length) {
    console.log('✅ 상태 규칙이 기본 규칙과 같은 값인 곳 0건');
  } else {
    console.log(`\n✗ 흡수 ${all.length}건 — 상태가 기본과 같은 값이라 사용자에게 반응이 보이지 않는다:\n`);
    for (const f of all) {
      console.log(`   ${f.file}`);
      console.log(`     ${f.selector}  {${f.props.join('; ')}}  ≡  ${f.base}`);
    }
    console.log('\n  → 복구는 새 색이 아니라 KSDS §4.3 색 8% 오버레이로 한다:');
    console.log('     background-image: linear-gradient(rgba(0,0,0,.08), rgba(0,0,0,.08));');
  }
}
process.exit(all.length ? 1 : 0);
