// /sl-credit 클라이언트 안전 상수·순수 함수 (DB 의존 없음 — 페이지에서 직접 import 가능).
// ProcType 의미는 lib/slInvoice.mjs PROC_TYPE 주석(★.206 실측: 판정 아님, 정책 스칼라)이 권위.

export const PROC_TYPE = Object.freeze({ PASS: 1086001, WARN: 1086002, BLOCK: 1086003 });

/** 시뮬레이션 판정 해석 — 초과가 아니면 항상 통과. 초과 시에만 procType으로 강도 결정. */
export function interpretSimulation({ isOverCredit, procType }) {
  if (!isOverCredit) return { verdict: 'pass', label: '통과 — 여신 한도 내' };
  if (procType === PROC_TYPE.PASS) return { verdict: 'pass', label: '초과지만 통제 없음(무시 설정)' };
  if (procType === PROC_TYPE.BLOCK) return { verdict: 'block', label: '차단 — 저장 불가' };
  return { verdict: 'warn', label: '경고 팝업 — 진행 여부 확인 후 저장 가능' };
}

export function fmtAmt(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  return Number(n).toLocaleString('ko-KR');
}

export function ymdDash(s) {
  const t = String(s ?? '').trim();
  return /^\d{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}` : t;
}

export function usagePct(used, limit) {
  const l = Number(limit);
  if (!Number.isFinite(l) || l <= 0) return null;
  return Math.round((Number(used) / l) * 100);
}

export function pctBadge(pct, isOver) {
  if (isOver) return 'over';
  if (pct === null || pct === undefined) return 'none';
  return pct >= 90 ? 'warn' : 'ok';
}

export const ENV_LABELS = Object.freeze({
  8019: '여신 수주통제',
  8020: '초과 시 처리(수주)',
  8021: '여신 명세서통제',
  8022: '초과 시 처리(명세서)',
  8023: '미출고 수주 유효기간(월)',
});
