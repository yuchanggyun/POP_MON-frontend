// POP 백엔드 개발(dev) 전용 인스턴스 — 172.18.100.71 / EVDMDEV, 포트 3014
//
// 운영 :3003 (.206/evdm) 과 완전 분리한다.
//   · `ConfigModule.forRoot({ envFilePath: '.env' })` 는 고정이지만 dotenv 는 **이미 존재하는
//     process.env 를 덮어쓰지 않는다** → 여기서 주입한 값이 `.env` 를 이긴다.
//   · 운영 DB 가드: MSSQL_HOST 가 .206 이면 즉시 중단.
//   · 운영 포트 가드: PORT 가 3003 이면 즉시 중단(운영 인스턴스와 충돌 방지).
//
// 사용: cd frontend/POPNEW/pop-monitoring-backend && npm run start:dev71
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env.dev71');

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

if (!injected.MSSQL_HOST || injected.MSSQL_HOST.includes('100.206')) {
  console.error(`[be:dev71] MSSQL_HOST=${injected.MSSQL_HOST} — 개발 기동기가 운영 DB를 가리킵니다. 중단.`);
  process.exit(1);
}
if (injected.PORT === '3003') {
  console.error('[be:dev71] PORT=3003 은 운영 인스턴스 포트입니다. 중단.');
  process.exit(1);
}

console.log(`[be:dev71] DB=${injected.MSSQL_HOST}/${injected.MSSQL_DB} (user=${injected.MSSQL_USER}) port=${injected.PORT}`);

// nest CLI 도 Windows 에서 .cmd spawn 시 EINVAL 이 나므로 JS 진입점을 node 로 직행한다.
const nestBin = resolve(root, 'node_modules', '@nestjs', 'cli', 'bin', 'nest.js');
const args = existsSync(nestBin) ? [nestBin, 'start', '--watch'] : [resolve(root, 'dist', 'main.js')];
if (!existsSync(nestBin)) console.log('[be:dev71] nest CLI 없음 → dist/main.js 로 기동(빌드본)');

spawn(process.execPath, args, {
  cwd: root, stdio: 'inherit', env: { ...process.env, ...injected },
}).on('exit', (code) => process.exit(code ?? 0));
