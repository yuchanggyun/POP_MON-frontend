// ============================================================================
//  pop-monitoring-backend 운영 기동기 — 포트 계약 강제 게이트
//  진입점: G:\KSYSTEM_AGENT\scripts\start-backend-3003.cmd (얇은 ASCII 래퍼)
//
//  ★ R-28 (2026-07-29) 코드화
//    G1  PORT 하드 강제  : 외부에서 주입된 PORT 환경변수는 무조건 폐기한다.
//                          (dotenv 는 기존 process.env 를 덮어쓰지 않으므로
//                           외부 주입이 .env 의 PORT=3003 을 이긴다 — 7회차 사고의 직접 원인)
//    G2  계약 포트 검증  : port-contract.mjs 의 허용 목록 밖이면 exit 1.
//    G3  포트 선점 검사  : 대상 포트가 LISTENING 이면 기존 PID·커맨드라인 출력 후 exit 1.
//    G4  기동 감사 로그  : PORT / 계약검증 / PID / 시각 을 1줄로 남긴다.
//
//  ★ 이 기동기는 어떤 프로세스도 죽이지 않는다. 종료가 필요하면 총괄 경유(표준 S-06).
//  ★ nest build 금지 (deleteOutDir:true 로 운영 dist 삭제) — dist/main.js 를 그대로 실행.
//    배포 절차 정본: docs\DEPLOY-DIST-SWAP.md
//
//  사용법
//    node scripts/start-backend.mjs                → 운영 기동 (PORT=3003 고정)
//    node scripts/start-backend.mjs 3015           → 격리 검증 기동
//    node scripts/start-backend.mjs 3015 --dry-run → 게이트만 돌리고 실제 기동 생략
// ============================================================================
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  PROD_PORT,
  validatePort,
  findListeners,
  describePid,
  writeAudit,
  auditLine,
} from './port-contract.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIT_LOG = resolve(root, 'logs', 'launch-audit.log');
const TAG = '[be:3003]';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const requested = argv.find((a) => !a.startsWith('--'));

// ---------------------------------------------------------------- [G1] PORT 하드 강제
const inherited = process.env.PORT;
delete process.env.PORT; // 상속된 값은 이 시점에서 폐기한다
if (inherited !== undefined) {
  console.error(
    `${TAG} [G1] 상속된 PORT=${inherited} 를 폐기했다. 이 기동기는 외부 PORT 주입을 신뢰하지 않는다.`,
  );
}

const targetRaw = requested ?? String(PROD_PORT);
if (requested) {
  console.error(`${TAG} [G1] 명시 인자로 지정된 포트: ${requested} (운영 기본값은 ${PROD_PORT})`);
} else {
  console.error(`${TAG} [G1] PORT 하드 강제: ${PROD_PORT}`);
}

// ---------------------------------------------------------------- [G2] 계약 검증
const verdict = validatePort(targetRaw);
if (!verdict.ok) {
  console.error(`\n${TAG} [G2] 기동 거부 — ${verdict.reason}`);
  console.error(`${TAG}      근거: .env.example §포트 계약 / docs\\PORT-CONTRACT.md`);
  console.error(`${TAG}      (2026-07-29 :3009 기동 사고 재발 방지 — R-28)\n`);
  writeAudit(
    AUDIT_LOG,
    auditLine({
      PORT: targetRaw,
      계약검증: 'REJECT',
      사유: verdict.reason,
      launcher: 'start-backend.mjs',
      inherited_PORT: inherited ?? 'none',
    }),
  );
  process.exit(1);
}
const port = verdict.port;
console.error(`${TAG} [G2] 계약 검증 OK — PORT=${port} 역할=${verdict.role}`);

// ---------------------------------------------------------------- [G3] 포트 선점 검사
const listeners = findListeners(port);
if (listeners.length > 0) {
  console.error(`\n${TAG} [G3] 기동 거부 — :${port} 가 이미 LISTENING 이다. 중복 인스턴스를 만들지 않는다.`);
  for (const pid of listeners) {
    const info = describePid(pid);
    if (info) {
      console.error(`${TAG}      PID=${pid}  기동=${info.start}`);
      console.error(`${TAG}      cmd=${info.cmd}`);
    } else {
      console.error(`${TAG}      PID=${pid}  (프로세스 정보 조회 불가)`);
    }
  }
  console.error(`${TAG}      조치: 이 기동기는 프로세스를 죽이지 않는다. 종료가 필요하면 총괄에 요청하라(표준 S-06).\n`);
  writeAudit(
    AUDIT_LOG,
    auditLine({
      PORT: port,
      계약검증: 'OK',
      선점검사: 'REJECT',
      점유PID: listeners.join(','),
      launcher: 'start-backend.mjs',
      inherited_PORT: inherited ?? 'none',
    }),
  );
  process.exit(1);
}
console.error(`${TAG} [G3] 포트 선점 없음 — :${port} 사용 가능`);

// ---------------------------------------------------------------- 산출물 확인
const entry = resolve(root, 'dist', 'main.js');
if (!existsSync(entry)) {
  console.error(`\n${TAG} 기동 거부 — dist/main.js 가 없다. 배포 산출물이 없는 상태다 — 총괄에 문의하라.`);
  console.error(`${TAG}      nest build 를 직접 돌리지 마라(deleteOutDir 로 운영 dist 삭제).`);
  console.error(`${TAG}      배포 절차 정본: docs\\DEPLOY-DIST-SWAP.md\n`);
  process.exit(1);
}

// ---------------------------------------------------------------- [G4] 감사 로그 + 기동
if (dryRun) {
  const line = auditLine({
    PORT: port,
    계약검증: 'OK',
    역할: verdict.role,
    선점검사: 'OK',
    PID: '(dry-run·기동생략)',
    launcher: 'start-backend.mjs',
    inherited_PORT: inherited ?? 'none',
    cwd: root,
  });
  console.error(line);
  writeAudit(AUDIT_LOG, line);
  console.error(`${TAG} [DRY-RUN] 게이트 G1~G4 전부 통과. 실제 기동은 생략한다.`);
  process.exit(0);
}

const child = spawn(process.execPath, [entry], {
  cwd: root, // envFilePath 는 './.env' 상대경로 — 루트 고정 필수
  stdio: 'inherit',
  env: { ...process.env, PORT: String(port) },
});

const line = auditLine({
  PORT: port,
  계약검증: 'OK',
  역할: verdict.role,
  선점검사: 'OK',
  PID: child.pid,
  launcher: 'start-backend.mjs',
  inherited_PORT: inherited ?? 'none',
  cwd: root,
});
console.error(line);
writeAudit(AUDIT_LOG, line);

child.on('exit', (code) => process.exit(code ?? 0));
