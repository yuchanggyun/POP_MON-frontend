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
 * category(2026-07-13 미불출 지연 추가): 입고<소요 = unreceived(미입고 — 구매/납품 문제),
 * 입고충족&불출<소요 = unissued(미불출 — 창고/현장 불출 문제). RS2가 두 조건의
 * 합집합만 반환하므로 여기서 상호배타 분류가 성립한다.
 */
/**
 * 반올림 잔여 행 판정 — SQL HAVING은 원시 소수로 판정하지만 응답 수량은
 * 반올림하므로, 반올림 후 입고부족·불출부족이 모두 0인 행(예: 소요 1 vs
 * 불출 0.9999)은 화면에 '부족 0'으로 떠서 혼란만 준다. 캐시 서비스가
 * 이 행을 제외한다 (실측 2026-07-13: 7,655행 중 5행).
 */
export const isRoundingDustRow = (row: PopInRateDelayRowDto): boolean =>
  row.shortQty === 0 && row.shortOutQty === 0;

export function mapDelayRow(r: PopInRateDelayRowDbDto): PopInRateDelayRowDto {
  const needQty = Math.round(toNum(r.NeedQty));
  const delvInQty = Math.round(toNum(r.DelvInQty));
  const outQty = Math.round(toNum(r.OutQty));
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
    shortQty: Math.max(0, needQty - delvInQty),
    shortOutQty: Math.max(0, needQty - outQty),
    category: delvInQty < needQty ? 'unreceived' : 'unissued',
    flowSrt: toStr(r.FlowSrt),
    flowEnd: toStr(r.FlowEnd),
    delayDays: toNum(r.DelayDays),
  };
}
