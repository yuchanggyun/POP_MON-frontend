// WMS 수불 기록 실행기 — EVDM_TWMSTrans append + EVDM_TWMSStock upsert. 신규 테이블만(ERP 불변).
// 순수 검증부(이 파일 상단) + DB 실행부(Task 2). 게이트는 wmsLocationWrite.isWmsWriteEnabled 재사용.

export const TRANS_RULES = {
  PUTAWAY: { from: false, to: true, stock: true },
  MOVE: { from: true, to: true, stock: true },
  PICK: { from: true, to: false, stock: true },
  EXCEPTION: { from: true, to: false, stock: false }, // 불일치 신고 — 재고 무변동
};

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function posInt(v) { return Number.isInteger(Number(v)) && Number(v) > 0; }

export function validateTransInput(p) {
  const rule = TRANS_RULES[p?.transType];
  if (!rule) return { ok: false, error: 'transType 오류', code: 'BAD_TYPE' };
  if (!RE_UUID.test(String(p?.clientReqId ?? ''))) return { ok: false, error: 'clientReqId UUID 필수', code: 'BAD_REQID' };
  if (!posInt(p?.itemSeq)) return { ok: false, error: 'itemSeq 필수', code: 'BAD_ITEM' };
  const q = Number(p?.qty);
  if (!Number.isFinite(q) || q <= 0 || Math.round(q * 1e5) !== q * 1e5) {
    return { ok: false, error: 'qty는 양수(소수 5자리 이내)', code: 'BAD_QTY' };
  }
  if (rule.from ? !posInt(p?.fromLocationSeq) : p?.fromLocationSeq != null) {
    return { ok: false, error: 'fromLocationSeq 룰 위반', code: 'BAD_FROM' };
  }
  if (rule.to ? !posInt(p?.toLocationSeq) : p?.toLocationSeq != null) {
    return { ok: false, error: 'toLocationSeq 룰 위반', code: 'BAD_TO' };
  }
  if (p.transType === 'MOVE' && Number(p.fromLocationSeq) === Number(p.toLocationSeq)) {
    return { ok: false, error: 'MOVE는 from≠to', code: 'BAD_TO' };
  }
  if (p?.lotNo != null && String(p.lotNo).length > 30) return { ok: false, error: 'lotNo 30자 초과', code: 'BAD_LOT' };
  const reason = p?.reason == null ? '' : String(p.reason);
  if (p.transType === 'EXCEPTION' && reason.trim() === '') return { ok: false, error: 'EXCEPTION은 사유 필수', code: 'BAD_REASON' };
  if (reason.length > 500) return { ok: false, error: '사유 500자 초과', code: 'BAD_REASON' };
  return { ok: true };
}
