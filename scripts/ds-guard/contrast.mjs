#!/usr/bin/env node
/**
 * KSDS ds-guard — 대비 게이트 (설계서 §5.2① · §7 G7)
 *
 *   node frontend/scripts/ds-guard/contrast.mjs [--json] [--verbose]
 *
 * 통과 조건 = **165조합 전건이 `expect` 와 일치**.
 *   pass = 기준 이상 · fail = 기준 미만(음성, 통과하면 오류) · n/a = 값만 기록하고 판정 안 함
 *
 * ⚠ "미달 0" 이라 쓰지 마라 — 음성 3건이 165에 포함되므로 "미달 0"과 동시에 성립할 수 없다
 *   (설계서 R3-m9: R2판 완료판정 ①이 자기모순이었다).
 *
 * exit 0 = 게이트 통과 / exit 1 = 불일치 또는 총계 어긋남
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { contrast, selfTest } from './lib/color.mjs';
import { loadTokens, resolveHex } from './lib/tokens.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKENS_CSS = join(HERE, '..', '..', 'styles', 'ks-tokens.css');
const SPEC_JSON = join(HERE, 'contrast-pairs.json');

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const verbose = argv.includes('--verbose');

// ── 0. 자기검정 — 계산기가 틀리면 그 뒤 전부가 무의미하다 ──────────────────
selfTest();

const T = loadTokens(TOKENS_CSS);
const spec = JSON.parse(readFileSync(SPEC_JSON, 'utf8'));
const hex = (name) => {
  const h = resolveHex(T.root, name);
  if (!h) throw new Error(`token is not a hex color: ${name} = ${T.root.get(name) ?? '(undefined)'}`);
  return h;
};

/** @type {{group:number,label:string,fg:string,bg:string,ratio:number,expect:string,min:number,ok:boolean,want?:number}[]} */
const rows = [];
const push = (group, label, fg, bg, expect, min, want, why) => {
  const ratio = contrast(hex(fg), hex(bg));
  const ok = expect === 'n/a' ? true : expect === 'pass' ? ratio >= min : ratio < min;
  rows.push({ group, label, fg, bg, ratio, expect, min, ok, want, why });
};

for (const g of spec.groups) {
  const A = spec.axes;
  switch (g.kind) {
    case 'cross': {
      for (const fg of A[g.fg]) {
        const ov = g.expectOverride?.[fg];
        for (const bg of A[g.bg]) push(g.id, g.name, fg, bg, ov?.expect ?? g.expect, g.min, undefined, ov?.why);
      }
      break;
    }
    case 'erpOnPairs': {
      // 축 자동 도출 — --erp-on-X 를 전수 찾아 --erp-X 와 짝짓는다.
      // R2판이 titlebar 를 빠뜨려 8로 셌던 오류(E-29)가 구조적으로 재발하지 않는다.
      const ons = T.erp.filter((k) => k.startsWith('--erp-on-')).sort();
      for (const on of ons) {
        const bg = '--erp-' + on.slice('--erp-on-'.length);
        if (!T.root.has(bg)) throw new Error(`${on} 의 짝 ${bg} 가 토큰 파일에 없다`);
        push(g.id, g.name, on, bg, g.expect, g.min);
      }
      break;
    }
    case 'explicit': {
      for (const p of g.pairs) push(g.id, g.name, p.fg, p.bg, p.expect, p.min ?? g.min, p.want, p.why);
      break;
    }
    case 'selfSoft': {
      for (const fg of A[g.fg]) {
        for (const on of g.on) {
          const bg = on === '@soft' ? `${fg}-soft` : on === '@tint' ? `${fg}-tint` : on;
          push(g.id, g.name, fg, bg, g.expect, g.min);
        }
      }
      break;
    }
    case 'focus': {
      for (const s of g.sub) {
        const bgs = Array.isArray(A[s.bg]) ? A[s.bg] : [s.bg];
        if (bgs.length !== s.count) throw new Error(`${s.id} 축 수 불일치: ${bgs.length} ≠ ${s.count}`);
        for (const bg of bgs) push(g.id, `${g.name} ${s.id}`, s.fg, bg, s.expect, g.min);
      }
      for (const n of g.negatives) push(g.id, `${g.name} ${n.id}`, n.fg, n.bg, n.expect, g.min, n.want, n.why);
      break;
    }
    default:
      throw new Error(`unknown group kind: ${g.kind}`);
  }
}

// ── 판정 ────────────────────────────────────────────────────────────────────
const tally = { count: rows.length, pass: 0, fail: 0, na: 0 };
for (const r of rows) tally[r.expect === 'n/a' ? 'na' : r.expect]++;
const mismatched = rows.filter((r) => !r.ok);

// want 가 명시된 행은 계산값과 대조한다(명세가 낡으면 잡아낸다)
const drifted = rows.filter((r) => r.want !== undefined && Math.abs(r.ratio - r.want) > 0.015);

const totalsOk =
  tally.count === spec.totals.count && tally.pass === spec.totals.pass &&
  tally.fail === spec.totals.fail && tally.na === spec.totals.na;

if (asJson) {
  console.log(JSON.stringify({ tokens: T.count, tally, expected: spec.totals, totalsOk, mismatched, drifted, rows }, null, 2));
} else {
  console.log(`KSDS 대비 게이트 — 토큰 ${T.count}종 · 조합 ${tally.count}건`);
  console.log(`  기대: pass ${spec.totals.pass} · fail ${spec.totals.fail} · n/a ${spec.totals.na} (계 ${spec.totals.count})`);
  console.log(`  실제: pass ${tally.pass} · fail ${tally.fail} · n/a ${tally.na} (계 ${tally.count})  ${totalsOk ? 'OK' : '✗ 총계 불일치'}`);
  if (verbose) {
    let cur = null;
    for (const r of rows) {
      if (r.group !== cur) { cur = r.group; console.log(`\n  [${r.group}] ${r.label.replace(/ F-.*| N\d$/, '')}`); }
      const mark = r.expect === 'n/a' ? '·' : r.ok ? '✓' : '✗';
      console.log(`    ${mark} ${r.ratio.toFixed(2).padStart(6)}  ${r.fg} on ${r.bg}  [${r.expect}${r.expect !== 'n/a' ? ' ≥' + r.min : ''}]`);
    }
    console.log('');
  }
  if (mismatched.length) {
    console.log(`\n✗ expect 불일치 ${mismatched.length}건 —`);
    for (const r of mismatched) {
      console.log(`   [${r.group}] ${r.fg} on ${r.bg} = ${r.ratio.toFixed(4)} · expect ${r.expect} (기준 ${r.min})`);
      if (r.why) console.log(`        ${r.why}`);
    }
  }
  if (drifted.length) {
    console.log(`\n⚠ 명세값과 계산값이 어긋난 행 ${drifted.length}건 (명세 갱신 필요) —`);
    for (const r of drifted) console.log(`   [${r.group}] ${r.fg} on ${r.bg}: 계산 ${r.ratio.toFixed(4)} vs 명세 ${r.want}`);
  }
  if (!mismatched.length && !drifted.length && totalsOk) {
    console.log('\n✅ 165조합 전건 expect 일치 — 게이트 통과');
  }
}

process.exit(mismatched.length === 0 && drifted.length === 0 && totalsOk ? 0 : 1);
