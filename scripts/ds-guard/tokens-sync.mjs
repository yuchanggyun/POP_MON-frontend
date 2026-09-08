#!/usr/bin/env node
/**
 * KSDS ds-guard — 토큰 정본 ↔ 사본 동기 검사 (설계서 §7 G5)
 *
 *   node frontend/scripts/ds-guard/tokens-sync.mjs
 *
 * 왜 사본이 존재하는가:
 *   `POPNEW/deploy/linux/popnew-deploy.sh:79` 가 `git archive <sha> POPNEW` 로
 *   **POPNEW 서브트리만** 추출한다. `frontend/styles/` 는 배포 빌드 시점에 없으므로
 *   POPNEW 의 globals.css 가 `../../../styles/ks-tokens.css` 를 import 하면
 *   **운영 빌드가 깨진다.** 그래서 사본을 두고, 어긋남은 이 게이트가 막는다.
 *
 * ⚠ 사본을 직접 고치지 마라. 정본(`frontend/styles/ks-tokens.css`)을 고치고 이 명령으로 동기한다:
 *     node frontend/scripts/ds-guard/tokens-sync.mjs --fix
 *
 * exit 0 = 동일 / exit 1 = 어긋남
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..'); // frontend/

const CANON = join(ROOT, 'styles', 'ks-tokens.css');
const COPIES = [join(ROOT, 'POPNEW', 'pop-monitoring-frontend', 'app', 'ks-tokens.css')];

const fix = process.argv.includes('--fix');

/** 줄바꿈을 정규화해서 비교한다 — git autocrlf 때문에 디스크상 CRLF/LF 가 갈릴 수 있다. */
const norm = (s) => s.replace(/\r\n/g, '\n');
const sha = (s) => createHash('sha256').update(norm(s), 'utf8').digest('hex');

if (!existsSync(CANON)) {
  console.error(`✗ 정본이 없다: ${CANON}`);
  process.exit(1);
}
const canonSrc = readFileSync(CANON, 'utf8');
const canonSha = sha(canonSrc);

console.log('KSDS 토큰 정본 ↔ 사본 동기 검사');
console.log(`  정본  ${relative(ROOT, CANON).replace(/\\/g, '/')}  sha256:${canonSha.slice(0, 16)}…`);

let bad = 0;
for (const p of COPIES) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (!existsSync(p)) {
    if (fix) { writeFileSync(p, canonSrc); console.log(`  ✚ 생성  ${rel}`); continue; }
    console.log(`  ✗ 사본 없음  ${rel}`);
    bad++; continue;
  }
  const s = sha(readFileSync(p, 'utf8'));
  if (s === canonSha) { console.log(`  ✓ 동일  ${rel}`); continue; }
  if (fix) { writeFileSync(p, canonSrc); console.log(`  ✚ 동기  ${rel}`); continue; }
  console.log(`  ✗ 어긋남 ${rel}  sha256:${s.slice(0, 16)}…`);
  bad++;
}

if (bad) {
  console.log(`\n✗ ${bad}건 어긋남 — 정본을 고친 뒤 아래로 동기하라(사본을 직접 고치지 마라):`);
  console.log('   node scripts/ds-guard/tokens-sync.mjs --fix');
} else {
  console.log(`\n✅ 사본 ${COPIES.length}개 전부 정본과 동일`);
}
process.exit(bad ? 1 : 0);
