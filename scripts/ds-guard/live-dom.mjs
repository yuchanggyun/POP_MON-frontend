#!/usr/bin/env node
/**
 * KSDS ds-guard — 라이브 DOM 스캔 스크립트 출력기
 *
 *   node frontend/scripts/ds-guard/live-dom.mjs            # 주입용 스크립트를 stdout 으로
 *   node frontend/scripts/ds-guard/live-dom.mjs --clip      # 클립보드 복사용(줄바꿈 유지)
 *   node frontend/scripts/ds-guard/live-dom.mjs --urls      # 검증 대상 URL 목록만
 *
 * 왜 CLI 가 직접 브라우저를 몰지 않는가:
 *   ⓐ 저장소에 puppeteer/playwright 의존성을 추가하지 않는다(ERP 웹은 dev 모드로 상시 기동 중이다).
 *   ⓑ 렌더 검증은 **배포서버 `.193` 에서만** 한다 — 로컬 서버 기동 금지(MEMORY `pages_view_on_deploy_only`).
 *   → 스크립트를 내주고, 실행은 devtools 콘솔이나 MCP 브라우저의 evaluate 로 한다.
 *
 * ⚠ 실행 전 반드시: **탭을 전면에 두고** 페이지가 렌더된 뒤에 돌린다.
 *    숨은 탭은 타이머가 지연돼 하이드레이션이 안 끝나고, 그러면 스크립트가
 *    FOUC_STILL_PRESENT 로 거부한다(거짓 통과를 내지 않기 위한 설계다).
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'lib', 'audit-dom.js');

/** 검증 대상 — 설계서 §6 P1 완료판정 ⑦ 의 "유형별 대표"에 맞춘다(파일이 아니라 유형을 고정한다). */
const TARGETS = [
  { app: 'ERP웹', base: 'http://172.18.100.193:3000', paths: [
    '/process-inventory',   // ✅ KSDS 적용 — 회귀 감시용 기준선 (실측 3,849검사·미달 0)
    '/cp-boom-fab',         // ✅ KSDS 적용
    '/bom-hub-mgmt',        // ❌ 미적용 — 모달 보유 (실측 미달 8)
    '/mon/Livemonitor',     // ❌ 미적용 — hex 최다 화면군
    '/erp',                 // 셸 — window.open 진입점
  ] },
  { app: 'POPNEW', base: 'http://172.18.100.193:3002', paths: [
    '/pop/work-entry/lines',  // 팔레트 정렬본 — 어두운 표면 보유
    '/pop/virt-work-entry',   // 팔레트 정렬본 — 드릴다운 칩(실사고 지점)
    '/monit/hed/wip',         // 사이니지 계열
    '/pop/base/proc-type',    // _meta-crud 13화면 대표
  ] },
];

const argv = process.argv.slice(2);

if (argv.includes('--urls')) {
  for (const t of TARGETS) for (const p of t.paths) console.log(`${t.base}${p}`);
  process.exit(0);
}

const src = readFileSync(SCRIPT, 'utf8');

if (!argv.includes('--clip')) {
  console.error('# KSDS 라이브 DOM 대비 스캔 — 아래 전문을 devtools 콘솔에 붙여넣거나 evaluate 로 주입하라.');
  console.error('# 대상 URL 목록: node scripts/ds-guard/live-dom.mjs --urls');
  console.error('# ⚠ 탭을 전면에 두고 렌더 완료 후 실행할 것.\n');
}
console.log(src);
