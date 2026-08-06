// 점프 계약: /scm/deal-statements → /scm/label-print
//
// ★**클라이언트 안전 모듈이다** — 서버 전용 의존(mssql, ksXml.mjs)을 절대 import 하지 마라.
//   페이지가 직접 import 하기 때문이며, 계약을 페이지에 인라인으로 베끼면 테스트가 실제 코드를 덮지 못한다
//   (osp-orders 는 인라인 상수라 그 문제가 남아 있다).
//
// ★키 확정 (2026-08-06 `.206` 실측): 거래명세서현황 SP 는 이 값을 **`InvoiceSeq`** 로 내보내는데
//   그 실체는 **`EVDM_TPUDealStatementFSCM.Seq`** 다. 이름이 달라 헷갈리기 쉽다.
//   4개 거래처 **666건 대조 — FSCM 미존재 0 / DealNo 불일치 0 / CustSeq 불일치 0.**
//
// ⚠ **payload 는 클라이언트가 만든다 = 신뢰할 수 없는 값이다.**
//   서버는 `seq` 만 받아 자기 힘으로 소유를 다시 검증한다(`resolveDealOwnership` → `checkDealScope`).
//   그래서 payload 에 `custSeq` 를 **일부러 넣지 않았다** — 넣으면 언젠가 그걸 권한 판단에 쓰게 된다.
export const LABEL_JUMP_KEY = 'scm.dealStatements.jump.labelPrint';

/** 선택 행 → 점프 payload. 키가 없으면 null(버튼을 막기 위한 신호). */
export function buildLabelJumpPayload(row, savedAt) {
  const seq = Number(row?.InvoiceSeq);
  if (!Number.isInteger(seq) || seq <= 0) return null;
  return {
    seq,
    dealNo: String(row?.DealNo ?? '').trim(),
    custName: String(row?.CustName ?? '').trim(),
    savedAt: Number.isInteger(savedAt) ? savedAt : 0,
  };
}

/** sessionStorage 원문 → payload. 파손/형식위반은 null 로 떨어뜨린다(예외를 던지지 않는다). */
export function parseLabelJumpPayload(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  const seq = Number(o?.seq);
  if (!Number.isInteger(seq) || seq <= 0) return null;
  return {
    seq,
    dealNo: typeof o.dealNo === 'string' ? o.dealNo.slice(0, 40) : '',
    custName: typeof o.custName === 'string' ? o.custName.slice(0, 60) : '',
    savedAt: Number(o.savedAt) || 0,
  };
}
