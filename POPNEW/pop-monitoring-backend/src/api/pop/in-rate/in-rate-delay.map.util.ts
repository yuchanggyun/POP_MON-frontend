import { PopInRateDelayRowDbDto } from './in-rate-qty.repository';
import { PopInRateDelayRowDto } from './dto/response';

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const toStr = (v: unknown): string => (v == null ? '' : String(v).trim());

/**
 * 자재 지연 DB행 → 응답 행 매핑.
 * shortQty(입고부족) = max(0, 소요 - 입고), shortOutQty(불출부족) = max(0, 소요 - 불출).
 *
 * category — 회사 룰 4종 (2026-07-15 사용자 확정, 조사원장
 * docs/superpowers/specs/2026-07-15-in-rate-delays-logic-review.md):
 * - `unreceived`   미입고: **발주(POQty>0) 나간 것만** 입고<소요 → 납품 독촉 (구매)
 * - `req_pending`  미입고 예상: 발주0·요청0 & 구매예정일 경과 → 즉시 구매요청 (설계/자재)
 * - `po_pending`   미입고 예상: 발주0·요청O & 구매예정일 경과 → 발주 처리 (구매)
 * - `unissued`     미불출: 입고 충족 & 불출<소요 (기준일=공정 계획시작일, 구매예정일 무관) → 창고/현장
 * 구매예정일 미도래 & 발주없음은 '정상'이라 RS2가 애초에 제외한다(목록 미포함).
 */
/**
 * 반올림 잔여 행 판정 — SQL HAVING은 원시 소수로 판정하지만 응답 수량은
 * 반올림하므로, 반올림 후 입고부족·불출부족이 모두 0인 행(예: 소요 1 vs
 * 불출 0.9999)은 화면에 '부족 0'으로 떠서 혼란만 준다. 캐시 서비스가
 * 이 행을 제외한다 (실측 2026-07-13: 7,655행 중 5행).
 */
export const isRoundingDustRow = (row: PopInRateDelayRowDto): boolean =>
  row.shortQty === 0 && row.shortOutQty === 0;

/** 회사 룰 카테고리 판정 (발주 단계 우선 — 미입고는 발주분만) */
function classifyDelay(input: {
  needQty: number;
  delvInQty: number;
  poQty: number;
  poReqQty: number;
  reqOverdueDays: number;
}): PopInRateDelayRowDto['category'] {
  // ① 발주 나간 것 중 입고 부족 = 진짜 미입고
  if (input.poQty > 0 && input.delvInQty < input.needQty) return 'unreceived';
  // ② 발주 전인데 구매요청 마감 경과 = 미입고 예상 (요청 유무로 조치 주체 구분)
  if (input.poQty <= 0 && input.reqOverdueDays > 0) {
    return input.poReqQty > 0 ? 'po_pending' : 'req_pending';
  }
  // ③ 그 외 = 미불출 (입고 충족·불출 부족. RS2가 이 조건으로만 남긴 행)
  return 'unissued';
}

export function mapDelayRow(r: PopInRateDelayRowDbDto): PopInRateDelayRowDto {
  const needQty = Math.round(toNum(r.NeedQty));
  const delvInQty = Math.round(toNum(r.DelvInQty));
  const outQty = Math.round(toNum(r.OutQty));
  const poQty = Math.round(toNum(r.POQty));
  const poReqQty = Math.round(toNum(r.POReqQty));
  const reqOverdueDays = toNum(r.ReqOverdueDays);
  return {
    modelSeq: toNum(r.ModelSeq),
    modelName: toStr(r.ModelName),
    serialNo: toStr(r.SerialNo),
    procTypeName: toStr(r.ProcTypeName),
    itemSeq: toNum(r.ItemSeq),
    itemNo: toStr(r.ItemNo),
    itemName: toStr(r.ItemName),
    needQty,
    delvQty: Math.round(toNum(r.DelvQty)),
    delvInQty,
    outQty,
    poReqQty,
    poQty,
    shortQty: Math.max(0, needQty - delvInQty),
    shortOutQty: Math.max(0, needQty - outQty),
    category: classifyDelay({
      needQty,
      delvInQty,
      poQty,
      poReqQty,
      reqOverdueDays,
    }),
    requestDate: toStr(r.RequestDate),
    reqOverdueDays,
    flowSrt: toStr(r.FlowSrt),
    flowEnd: toStr(r.FlowEnd),
    delayDays: toNum(r.DelayDays),
  };
}
