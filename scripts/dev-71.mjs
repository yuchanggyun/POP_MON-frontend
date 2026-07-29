// 개발(dev) 전용 인스턴스 기동 — 172.18.100.71 / EVDMDEV, 포트 3013, dist=.next-dev
//
// 왜 별도 기동기가 필요한가:
//   1) 운영 대상 :3000 인스턴스와 **완전 분리**한다. `.env.development.local` 을 쓰면 :3000도
//      `next dev` 라 같이 집어삼킨다 — 그래서 파일명을 `.env.dev71.local` 로 두고 여기서 명시 주입한다.
//   2) `lib/db.mjs` 는 **이미 주입된 process.env 를 우선**한다(L19 가드) → 여기서 넣은 값이 .env.local 을 이긴다.
//   3) `NEXT_DIST_DIR=.next-dev` 로 빌드 산출물을 분리한다(next.config.mjs 의 distDir 분기). 공유 `.next` 손상으로 :3000 의 main.js/_app.js 가
//      404 나면서 렌더 검증이 며칠 막혔던 사고 재발 방지(docs/scm-web/probes/phase1_wrapup.md §1-2).
//
// 사용: cd frontend && npm run dev:71
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env.dev71.local');

if (!existsSync(envPath)) {
  console.error(`[dev:71] ${envPath} 가 없습니다. 개발 DB 자격증명 파일을 먼저 만드세요(.env.* 는 git-ignored).`);
  process.exit(1);
}

const injected = {};
for (const raw of readFileSync(envPath, 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#') || !line.includes('=')) continue;
  const i = line.indexOf('=');
  injected[line.slice(0, i).trim()] = line.slice(i + 1).split('#')[0].trim();
}

// 운영 DB로 잘못 붙는 사고 차단 — 개발 기동기가 .206 을 가리키면 즉시 중단한다.
if (!injected.DB_HOST || injected.DB_HOST.includes('100.206')) {
  console.error(`[dev:71] DB_HOST=${injected.DB_HOST} — 개발 기동기가 운영 DB를 가리킵니다. 중단.`);
  process.exit(1);
}

const PORT = process.env.DEV71_PORT || '3013';
console.log(`[dev:71] DB=${injected.DB_HOST}/${injected.DB_NAME} (user=${injected.DB_USER}) port=${PORT} dist=.next-dev`);

// next 바이너리(JS)를 node로 직접 실행한다. Windows에서 `npx.cmd` 를 spawn하면 EINVAL(실측) —
// shell:true 로 우회하면 인자 따옴표 처리가 얽히므로 바이너리 직행이 안전하다.
const nextBin = resolve(root, 'node_modules', 'next', 'dist', 'bin', 'next');
if (!existsSync(nextBin)) {
  console.error(`[dev:71] next 바이너리를 찾을 수 없습니다: ${nextBin}`);
  process.exit(1);
}

// dist 분리는 next.config.mjs 의 distDir 분기로 한다 — `next dev` 에는 --dist-dir 옵션이 없다(실측).
spawn(process.execPath, [nextBin, 'dev', '-p', PORT],
  { cwd: root, stdio: 'inherit', env: { ...process.env, ...injected, PORT, NEXT_DIST_DIR: '.next-dev' } },
).on('exit', (code) => process.exit(code ?? 0));
