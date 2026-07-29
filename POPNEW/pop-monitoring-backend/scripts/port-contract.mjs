// ============================================================================
//  포트 계약 — 단일 정본 (기동기 공용)
//  근거: .env.example §포트 계약 · docs\PORT-CONTRACT.md · docs\AGENT-BOOTSTRAP.md H1/H9
//
//  ★ R-28 (2026-07-29, 9회차 정기점검)
//    같은 날 두 번(00:03:36 / 06:57:02) 계약 밖 포트 :3009 에 백엔드가 떴다.
//    7회차에서 "문서 경고로는 못 막는다 — 기동 스크립트가 포트를 강제해야 한다"고
//    결론냈으나 코드화하지 않아 그대로 재발했다. 이 파일이 그 코드화다.
//
//  운영 기동기(start-backend.mjs)와 개발 기동기(dev-71.mjs)가 이 표 하나를 공유한다.
//  계약을 바꿀 일이 생기면 여기만 고친다. 표를 복사하지 마라(정본 1개 원칙).
// ============================================================================
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/** 허용 포트 — 고정값 */
export const ALLOWED_FIXED = Object.freeze({
  3003: '백엔드 운영',
  3014: '개발 전용',
});

/** 허용 포트 — 격리 검증용 임시 대역 */
export const ISOLATED_MIN = 3015;
export const ISOLATED_MAX = 65535;

/**
 * 명시적 불허 — 타 서비스가 점유한다. 허용 대역과 겹치지 않지만
 * "왜 안 되는지"를 사람이 읽을 수 있게 사유를 붙여 둔다.
 * 3001 은 어떤 경우에도 허용 목록에 넣지 않는다(Argo 앱 자신 — kill 되면 Argo 가 내려간다).
 */
export const FORBIDDEN = Object.freeze({
  3000: 'frontend — ERP 웹 (Next Pages Router)',
  3001: '🚨 Argo 앱 자신 — 어떤 경우에도 불가',
  3002: 'pop-monitoring-frontend — POP 웹 (Next App Router)',
  3012: 'POP 프론트 개발 인스턴스',
  3013: 'ERP 웹 개발 인스턴스 (상시 점유)',
});

/** 운영 DB(.206) 식별자 — 개발 기동기가 운영을 가리키면 즉시 중단시킬 때 쓴다 (H9) */
export const PROD_DB_HOST_MARK = '100.206';

/** 운영 백엔드 계약 포트 */
export const PROD_PORT = 3003;

/**
 * 포트 계약 검증. throw 하지 않는 순수 함수 —
 * 막아야 하는 쪽과 통과해야 하는 쪽을 둘 다 실행해 볼 수 있어야 한다 (게이트 G4).
 * @returns {{ok: boolean, port: number|null, role: string|null, reason: string|null}}
 */
export function validatePort(raw) {
  const text = String(raw ?? '').trim();

  if (text === '') {
    return { ok: false, port: null, role: null, reason: 'PORT 값이 비어 있다.' };
  }
  if (!/^[0-9]+$/.test(text)) {
    return { ok: false, port: null, role: null, reason: `PORT 값이 숫자가 아니다: "${text}"` };
  }

  const port = Number(text);

  if (FORBIDDEN[port]) {
    return {
      ok: false,
      port,
      role: null,
      reason: `${port} 은(는) 타 서비스 전용 포트다 — ${FORBIDDEN[port]}`,
    };
  }
  if (ALLOWED_FIXED[port]) {
    return { ok: true, port, role: ALLOWED_FIXED[port], reason: null };
  }
  if (port >= ISOLATED_MIN && port <= ISOLATED_MAX) {
    return { ok: true, port, role: '격리 검증용 임시', reason: null };
  }

  return {
    ok: false,
    port,
    role: null,
    reason:
      `${port} 은(는) 계약 밖 포트다. 허용: ` +
      `3003(백엔드 운영) / 3014(개발 전용) / ${ISOLATED_MIN}~${ISOLATED_MAX}(격리 검증용 임시)`,
  };
}

/**
 * 해당 포트를 LISTENING 중인 PID 목록. netstat -ano 실측.
 * 출력은 OEM 코드페이지라 latin1 로 읽는다(필요한 필드는 전부 ASCII).
 */
export function findListeners(port) {
  let out = '';
  try {
    out = execFileSync('netstat', ['-ano'], { encoding: 'latin1', windowsHide: true });
  } catch {
    return []; // netstat 실패 시 선점 판정 불가 — 호출측에서 '확인 불가'로 다룬다
  }
  const pids = new Set();
  for (const line of out.split('\n')) {
    if (!/LISTENING/.test(line)) continue;
    const m = line.trim().split(/\s+/);
    if (m.length < 5) continue;
    const local = m[1];
    const pid = m[4];
    if (local.endsWith(`:${port}`)) pids.add(pid);
  }
  return [...pids];
}

/** PID 의 기동시각·커맨드라인. 조회 실패 시 null. */
export function describePid(pid) {
  try {
    const ps =
      `$o=Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' -ErrorAction SilentlyContinue;` +
      `if($o){ $o.CreationDate.ToString('yyyy-MM-dd HH:mm:ss') + '|' + $o.CommandLine }`;
    const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim();
    if (!out) return null;
    const i = out.indexOf('|');
    return { start: out.slice(0, i), cmd: out.slice(i + 1).trim() };
  } catch {
    return null;
  }
}

/** 기동 감사 로그 1줄 — 사고 후 추적이 안 되는 것이 R-28 의 절반이다. */
export function writeAudit(logPath, line) {
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    appendFileSync(logPath, line + '\n', 'utf8');
    return true;
  } catch {
    return false;
  }
}

export function auditLine(fields) {
  const ts = new Date()
    .toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' })
    .replace('T', ' ');
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v}`);
  return `[${ts}] ${parts.join(' ')}`;
}

// --------------------------------------------------------------------------
//  자체 검증: node scripts/port-contract.mjs --selftest
//  막아야 하는 쪽(정탐)과 통과해야 하는 쪽(오탐 방지)을 둘 다 돌린다 — 게이트 G4.
// --------------------------------------------------------------------------
if (process.argv[2] === '--selftest') {
  const MUST_PASS = [
    [3003, '백엔드 운영'],
    ['3003', '백엔드 운영'],
    [3014, '개발 전용'],
    [3015, '격리 검증용 임시'],
    [3016, '격리 검증용 임시'],
    [65535, '격리 검증용 임시'],
  ];
  const MUST_BLOCK = [3009, 3001, 3000, 3002, 3012, 3013, 3004, 80, 0, 65536, 99999, '', 'abc', '30a3', null, undefined];

  let pass = 0;
  let fail = 0;
  const log = [];

  for (const [p, role] of MUST_PASS) {
    const r = validatePort(p);
    if (r.ok && r.role === role) {
      pass++;
      log.push(`  PASS  통과기대 ${JSON.stringify(p)} → OK (역할=${r.role})`);
    } else {
      fail++;
      log.push(`  FAIL  통과기대 ${JSON.stringify(p)} → 차단됨: ${r.reason}`);
    }
  }
  for (const p of MUST_BLOCK) {
    const r = validatePort(p);
    if (!r.ok) {
      pass++;
      log.push(`  PASS  차단기대 ${JSON.stringify(p)} → 차단 (${r.reason})`);
    } else {
      fail++;
      log.push(`  FAIL  차단기대 ${JSON.stringify(p)} → 통과해 버림 (역할=${r.role})`);
    }
  }

  console.log('[port-contract selftest] 양방향 검증 (G4)');
  console.log(log.join('\n'));
  console.log(
    `[port-contract selftest] 통과기대 ${MUST_PASS.length}건 / 차단기대 ${MUST_BLOCK.length}건 ` +
      `= 총 ${MUST_PASS.length + MUST_BLOCK.length}건 중 PASS ${pass} · FAIL ${fail}`,
  );
  process.exit(fail === 0 ? 0 : 1);
}
