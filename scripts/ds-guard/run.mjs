#!/usr/bin/env node
/**
 * KSDS ds-guard — 정적 게이트 일괄 실행 (설계서 §7)
 *
 *   node frontend/scripts/ds-guard/run.mjs
 *
 * 포함: ① 대비 165조합  ② hover 흡수  ③ 토큰 정본 무결성
 * 미포함: **라이브 DOM 스캔** — 브라우저가 필요하므로 별도다(`live-dom.mjs`).
 *
 * ⛔ 이 게이트가 통과해도 "적용 완료"라 쓰지 마라.
 *   2026-09-07 첫 적용에서 빌드·타입·테스트·postcss·hex 0건 **다섯이 전부 통과한 채로**
 *   hover 소실 3건 + 대비 1.00 글자 소실 + 컨트롤 경계 미달이 나갔다.
 *   그때 결함을 찾은 것은 **배포본 라이브 DOM 스캔뿐**이었다.
 *   → 화면 작업의 완료 판정에는 `live-dom.mjs` 결과가 반드시 포함돼야 한다.
 *
 * exit 0 = 전건 통과 / exit 1 = 하나라도 실패
 */

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const run = (file, args = []) =>
  spawnSync(process.execPath, [join(HERE, file), ...args], { encoding: 'utf8', cwd: join(HERE, '..', '..') });

const CHECKS = [
  { id: 'G5', name: '토큰 정본 ↔ POPNEW 사본 동기', file: 'tokens-sync.mjs' },
  { id: 'G7', name: '대비 165조합 (§5.2①)', file: 'contrast.mjs' },
  { id: 'G-hover', name: 'hover 흡수 (첫 적용 실사고 유형)', file: 'hover-collapse.mjs' },
];

let failed = 0;
console.log('═'.repeat(70));
console.log('KSDS ds-guard — 정적 게이트');
console.log('═'.repeat(70));

for (const c of CHECKS) {
  const r = run(c.file);
  const ok = r.status === 0;
  if (!ok) failed++;
  console.log(`\n[${ok ? 'PASS' : 'FAIL'}] ${c.id} — ${c.name}`);
  const out = (r.stdout || '').trimEnd();
  console.log(out.split('\n').map((l) => '   ' + l).join('\n'));
  if (r.stderr && r.stderr.trim()) console.log(r.stderr.trimEnd().split('\n').map((l) => '   ! ' + l).join('\n'));
}

console.log('\n' + '═'.repeat(70));
if (failed) {
  console.log(`✗ ${failed}/${CHECKS.length} 게이트 실패`);
} else {
  console.log(`✅ ${CHECKS.length}/${CHECKS.length} 정적 게이트 통과`);
  console.log('');
  console.log('   ⚠ 화면을 수정했다면 여기서 끝내지 마라 — 라이브 DOM 스캔이 남았다:');
  console.log('     node scripts/ds-guard/live-dom.mjs --urls    # 대상 URL');
  console.log('     node scripts/ds-guard/live-dom.mjs           # 주입 스크립트');
}
console.log('═'.repeat(70));
process.exit(failed ? 1 : 0);
