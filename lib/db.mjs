// frontend/lib/db.mjs
// 공통 mssql 풀 모듈 (READ-ONLY 대상 = .206 EVDM).
// Next.js API 라우트(.ts)와 standalone node 스모크(.mjs) 양쪽에서 import 가능하도록 ESM(.mjs)로 작성.
// 자격증명은 .env.local (DB_USER/DB_PW/DB_HOST/DB_PORT/DB_NAME)에서만 읽는다. 하드코딩 금지.
import sql from 'mssql';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * .env.local 을 직접 파싱해 process.env 에 주입한다.
 * Next.js 런타임에서는 이미 주입돼 있으므로 no-op에 가깝지만,
 * bare `node lib/__smoke__/*.mjs` 실행 시엔 이 로더가 자격증명을 채운다.
 * 이미 설정된 값은 덮어쓰지 않는다(런타임 우선).
 */
function loadEnvLocal() {
  if (process.env.DB_HOST && process.env.DB_NAME) return; // 이미 주입됨
  const envPath = path.resolve(__dirname, '..', '.env.local');
  let raw;
  try {
    raw = fs.readFileSync(envPath, 'utf-8');
  } catch {
    return; // 파일 없으면 조용히 통과 (process.env 만 사용)
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    // 값에서 인라인 주석(# ...) 및 양끝 공백 제거
    let val = trimmed.slice(idx + 1);
    const hashPos = val.indexOf('#');
    if (hashPos >= 0) val = val.slice(0, hashPos);
    val = val.trim();
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

let cachedPool = null;

/**
 * 캐시된 mssql ConnectionPool 반환. 끊긴 풀은 정리 후 재생성.
 * @returns {Promise<import('mssql').ConnectionPool>}
 */
export async function getPool() {
  if (cachedPool && cachedPool.connected) return cachedPool;
  if (cachedPool && !cachedPool.connected) {
    try { await cachedPool.close(); } catch { /* ignore */ }
    cachedPool = null;
  }

  loadEnvLocal();

  const rawHost = process.env.DB_HOST || process.env.DB_SERVER || '127.0.0.1';
  let server = rawHost;
  let port;
  // host:port 형식 지원 (.env.local 은 DB_HOST/DB_PORT 분리이지만 방어)
  if (rawHost.includes(':')) {
    const [h, p] = rawHost.split(':');
    server = h;
    port = Number(p) || undefined;
  }
  const envPort = process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined;
  port = envPort || port;

  const config = {
    user: process.env.DB_USER,
    password: process.env.DB_PW || process.env.DB_PASSWORD,
    server,
    database: process.env.DB_NAME,
    ...(port ? { port } : {}),
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
    // BOMHub PBOM 조회 SP 실측 13s — 기본 15s로는 경합. 상한이므로 기존 빠른 쿼리에 영향 없음
    requestTimeout: 60_000,
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  };

  try {
    cachedPool = await new sql.ConnectionPool(config).connect();
    return cachedPool;
  } catch (error) {
    cachedPool = null;
    throw error;
  }
}

export { sql };
