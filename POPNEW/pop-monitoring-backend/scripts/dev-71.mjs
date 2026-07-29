// POP 백엔드 개발(dev) 전용 인스턴스 — 172.18.100.71 / EVDMDEV, 포트 3014
//
// 운영 :3003 (.206/evdm) 과 완전 분리한다.
//   · `ConfigModule.forRoot({ envFilePath: '.env' })` 는 고정이지만 dotenv 는 **이미 존재하는
//     process.env 를 덮어쓰지 않는다** → 여기서 주입한 값이 `.env` 를 이긴다.
//   · 운영 DB 가드(H9): MSSQL_HOST **또는 DB_HOST** 가 .206 이면 즉시 중단.
//   · 운영 포트 가드: PORT 가 3003 이면 즉시 중단(운영 인스턴스와 충돌 방지).
//
// ★ R-28 (2026-07-29) — 운영 기동기(start-backend.mjs)와 **같은 포트 계약표**를 쓴다.
//   D1 PORT 하드 강제 : 외부 주입 PORT 폐기, .env.dev71 의 PORT 만 신뢰
//   D2 계약 포트 검증 : port-contract.mjs 허용 목록 밖이면 중단 (3001 은 어떤 경우에도 불가)
//   D3 포트 선점 검사 : 대상 포트가 이미 LISTENING 이면 PID·커맨드라인 출력 후 중단
//   D4 기동 감사 로그 : PORT / 계약검증 / PID / 시각 1줄
//
// 사용: cd frontend/POPNEW/pop-monitoring-backend && npm run start:dev71
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  PROD_PORT,
  PROD_DB_HOST_MARK,
  validatePort,
  findListeners,
  describePid,
  writeAudit,
  auditLine,
} from './port-contract.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env.dev71');
const AUDIT_LOG = resolve(root, 'logs', 'launch-audit.log');

if (!existsSync(envPath)) {
  console.error(`[be:dev71] ${envPath} 없음. 개발 DB 자격증명 파일을 먼저 만드세요(.env.* 는 git-ignored).`);
  process.exit(1);
}

const injected = {};
for (const raw of readFileSync(envPath, 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#') || !line.includes('=')) continue;
  const i = line.indexOf('=');
  injected[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

// -------------------------------------------------- [D1] PORT 하드 강제
// 외부에서 주입된 PORT 는 폐기하고 .env.dev71 의 값만 신뢰한다.
// (순수 정리 작업이라 안전 가드보다 앞에 둔다 — 부작용이 없다.)
if (process.env.PORT !== undefined) {
  console.error(
    `[be:dev71] [D1] 상속된 PORT=${process.env.PORT} 를 폐기했다. .env.dev71 의 PORT 만 사용한다.`,
  );
  delete process.env.PORT;
}

// -------------------------------------------------- [H9] 운영 DB 가드 (유지·강화)
// 기존 가드는 injected.MSSQL_HOST 만 봤다. DB_HOST 로도 주소가 들어올 수 있어 둘 다 본다.
//
// 자식 프로세스 env 는 { ...process.env, ...injected } 이므로 **injected 가 실효값**이다.
//   · 실효값이 .206 이면            → 중단 (운영 오접속)
//   · 실효값은 .71 인데 주변 env 가 .206 이면 → 경고만 (과잉차단 방지, G4)
//     .env.dev71 이 이미 덮어썼으므로 실제 접속은 개발DB로 간다.
for (const key of ['MSSQL_HOST', 'DB_HOST']) {
  const effective = injected[key] ?? process.env[key];
  const ambient = process.env[key];

  if (effective && effective.includes(PROD_DB_HOST_MARK)) {
    console.error(`[be:dev71] ${key}=${effective} — 개발 기동기가 운영 DB(.206)를 가리킵니다. 중단.`);
    process.exit(1);
  }
  if (ambient && ambient.includes(PROD_DB_HOST_MARK) && effective !== ambient) {
    console.error(
      `[be:dev71] [경고] 셸 환경의 ${key}=${ambient}(운영)를 .env.dev71 의 ${effective} 로 덮어썼습니다. 실제 접속은 개발DB입니다.`,
    );
  }
}
if (!injected.MSSQL_HOST) {
  console.error('[be:dev71] MSSQL_HOST 가 .env.dev71 에 없습니다. 중단.');
  process.exit(1);
}

// -------------------------------------------------- [D2] 포트 계약 검증
if (injected.PORT === String(PROD_PORT)) {
  console.error(`[be:dev71] [D2] PORT=${PROD_PORT} 은 운영 인스턴스 포트입니다. 개발 기동기로는 띄우지 않습니다. 중단.`);
  process.exit(1);
}
const verdict = validatePort(injected.PORT);
if (!verdict.ok) {
  console.error(`[be:dev71] [D2] 기동 거부 — ${verdict.reason}`);
  console.error('[be:dev71]      근거: .env.example §포트 계약 / docs\\PORT-CONTRACT.md (R-28)');
  writeAudit(
    AUDIT_LOG,
    auditLine({
      PORT: injected.PORT ?? '(미지정)',
      계약검증: 'REJECT',
      사유: verdict.reason,
      launcher: 'dev-71.mjs',
    }),
  );
  process.exit(1);
}
const devPort = verdict.port;
console.error(`[be:dev71] [D2] 계약 검증 OK — PORT=${devPort} 역할=${verdict.role}`);

// -------------------------------------------------- [D3] 포트 선점 검사
const listeners = findListeners(devPort);
if (listeners.length > 0) {
  console.error(`[be:dev71] [D3] 기동 거부 — :${devPort} 가 이미 LISTENING 이다. 중복 인스턴스를 만들지 않는다.`);
  for (const pid of listeners) {
    const info = describePid(pid);
    if (info) {
      console.error(`[be:dev71]      PID=${pid}  기동=${info.start}`);
      console.error(`[be:dev71]      cmd=${info.cmd}`);
    } else {
      console.error(`[be:dev71]      PID=${pid}  (프로세스 정보 조회 불가)`);
    }
  }
  console.error('[be:dev71]      조치: 이 기동기는 프로세스를 죽이지 않는다. 종료가 필요하면 총괄에 요청하라(S-06).');
  writeAudit(
    AUDIT_LOG,
    auditLine({
      PORT: devPort,
      계약검증: 'OK',
      선점검사: 'REJECT',
      점유PID: listeners.join(','),
      launcher: 'dev-71.mjs',
    }),
  );
  process.exit(1);
}
console.error(`[be:dev71] [D3] 포트 선점 없음 — :${devPort} 사용 가능`);

console.log(`[be:dev71] DB=${injected.MSSQL_HOST}/${injected.MSSQL_DB} (user=${injected.MSSQL_USER}) port=${devPort}`);

// nest CLI 도 Windows 에서 .cmd spawn 시 EINVAL 이 나므로 JS 진입점을 node 로 직행한다.
//
// ★ R-31 (2026-07-29) — 개발 watch 산출물을 운영 dist/ 에서 격리한다.
//   nest-cli.json 의 `deleteOutDir: true` + tsconfig.json 의 `outDir: ./dist` 조합 때문에
//   여기서 띄운 watch 가 **운영 배포용 dist/ 를 기동 시 전삭제하고 계속 덮어썼다.**
//   nest-cli.json 은 운영 빌드 계약이라 건드리지 않고, 개발 기동기에만
//   `-p tsconfig.dev71.json`(nest start 의 tsconfig 지정 옵션, `nest start --help` 실측)을 붙여
//   outDir 를 dist.dev71/ 로 옮긴다. 삭제·덮어쓰기 대상도 함께 dist.dev71/ 로 옮겨간다.
const DEV_TSCONFIG = 'tsconfig.dev71.json';
const DEV_OUT_DIR = 'dist.dev71';
const nestBin = resolve(root, 'node_modules', '@nestjs', 'cli', 'bin', 'nest.js');
// 격리 tsconfig 가 없으면 nest 는 tsconfig.json(outDir=./dist)으로 되돌아갈 여지가 있다 → 조용한 회귀 방지.
if (existsSync(nestBin) && !existsSync(resolve(root, DEV_TSCONFIG))) {
  console.error(`[be:dev71] [R-31] ${DEV_TSCONFIG} 없음 — 운영 dist/ 오염 위험이 있어 기동하지 않는다. 중단.`);
  process.exit(1);
}
const args = existsSync(nestBin)
  ? [nestBin, 'start', '--watch', '-p', DEV_TSCONFIG]
  : [resolve(root, DEV_OUT_DIR, 'main.js')];
if (!existsSync(nestBin)) console.log(`[be:dev71] nest CLI 없음 → ${DEV_OUT_DIR}/main.js 로 기동(빌드본)`);
else console.error(`[be:dev71] [R-31] 산출물 격리 — outDir=${DEV_OUT_DIR} (운영 dist/ 는 건드리지 않는다)`);

// 게이트만 돌리고 실제 기동은 생략: node scripts/dev-71.mjs --dry-run
if (process.argv.includes('--dry-run')) {
  const dryLine = auditLine({
    PORT: devPort,
    계약검증: 'OK',
    역할: verdict.role,
    선점검사: 'OK',
    PID: '(dry-run·기동생략)',
    DB: `${injected.MSSQL_HOST}/${injected.MSSQL_DB}`,
    launcher: 'dev-71.mjs',
    cwd: root,
  });
  console.error(dryLine);
  writeAudit(AUDIT_LOG, dryLine);
  console.error('[be:dev71] [DRY-RUN] 게이트 D1~D4 전부 통과. 실제 기동은 생략한다.');
  process.exit(0);
}

const child = spawn(process.execPath, args, {
  cwd: root, stdio: 'inherit', env: { ...process.env, ...injected },
});

// -------------------------------------------------- [D4] 기동 감사 로그
const line = auditLine({
  PORT: devPort,
  계약검증: 'OK',
  역할: verdict.role,
  선점검사: 'OK',
  PID: child.pid,
  DB: `${injected.MSSQL_HOST}/${injected.MSSQL_DB}`,
  outDir: existsSync(nestBin) ? DEV_OUT_DIR : '(빌드본 직행)',
  launcher: 'dev-71.mjs',
  cwd: root,
});
console.error(line);
writeAudit(AUDIT_LOG, line);

child.on('exit', (code) => process.exit(code ?? 0));
