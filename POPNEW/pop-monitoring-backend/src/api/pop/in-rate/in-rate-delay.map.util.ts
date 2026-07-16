import { PopInRateDelayRowDbDto } from './in-rate-qty.repository';
import { PopInRateDelayRowDto } from './dto/response';

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const toStr = (v: unknown): string => (v == null ? '' : String(v).trim());

/**
 * 자재 입고 지연 DB행 → 응답 행 매핑 (입고 전용 3종).
 * shortQty(입고부족) = max(0, 소요 - 입고).
 * - `unreceived`  미입고: 발주(POQty>0) & 입고<소요 → 납품 독촉(구매)
 * - `req_pending` 예상: 발주0·요청0 & 구매예정일 경과 → 즉시 구매요청(설계/자재)
 * - `po_pending`  예상: 발주0·요청O & 구매예정일 경과 → 발주 처리(구매)
 * RS2 HAVING 이 위 조건(①발주분 입고부족 / ②발주0 예정일경과)만 남기므로
 * 매퍼는 이 3종으로 귀결된다. 미불출(불출<소요)은 이 화면에서 다루지 않는다.
 */

/** 반올림 잔여 행 판정 — 반올림 후 입고부족 0 이면 화면 혼란만 주므로 캐시가 제외 */
export const isRoundingDustRow = (row: PopInRateDelayRowDto): boolean =>
  row.shortQty === 0;

/** 입고 지연 카테고리 판정 (발주 단계 우선 — 미입고는 발주분만) */
function classifyDelay(input: {
  needQty: number;
  delvInQty: number;
  poQty: number;
  poReqQty: number;
}): PopInRateDelayRowDto['category'] {
  if (input.poQty > 0 && input.delvInQty < input.needQty) return 'unreceived';
  // 발주 전 — 구매요청 유무로 조치 주체 구분
  return input.poReqQty > 0 ? 'po_pending' : 'req_pending';
}

export function mapDelayRow(r: PopInRateDelayRowDbDto): PopInRateDelayRowDto {
  const needQty = Math.round(toNum(r.NeedQty));
  const delvInQty = Math.round(toNum(r.DelvInQty));
  const poQty = Math.round(toNum(r.POQty));
  const poReqQty = Math.round(toNum(r.POReqQty));
  const reqOverdueDays = toNum(r.ReqOverdueDays);
  return {
    modelSeq: toNum(r.ModelSeq),
    modelName: toStr(r.ModelName),
    serialNo: toStr(r.SerialNo),
    specSeq: toNum(r.SpecSeq),
    specName: toStr(r.SpecName),
    procTypeName: toStr(r.ProcTypeName),
    itemSeq: toNum(r.ItemSeq),
    itemNo: toStr(r.ItemNo),
    itemName: toStr(r.ItemName),
    needQty,
    delvQty: Math.round(toNum(r.DelvQty)),
    delvInQty,
    poReqQty,
    poQty,
    shortQty: Math.max(0, needQty - delvInQty),
    category: classifyDelay({ needQty, delvInQty, poQty, poReqQty }),
    requestDate: toStr(r.RequestDate),
    reqOverdueDays,
    flowSrt: toStr(r.FlowSrt),
    flowEnd: toStr(r.FlowEnd),
    delayDays: toNum(r.DelayDays),
  };
}
