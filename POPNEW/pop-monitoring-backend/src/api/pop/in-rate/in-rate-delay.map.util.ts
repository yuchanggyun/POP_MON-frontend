import { PopInRateDelayRowDbDto } from './in-rate-qty.repository';
import { PopInRateDelayRowDto } from './dto/response';

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const toStr = (v: unknown): string => (v == null ? '' : String(v).trim());

/**
 * 자재 지연 DB행 → 응답 행 매핑.
 * shortQty(부족수량) = max(0, 소요 - 입고) — 화면 정렬/합계의 단일 출처.
 */
export function mapDelayRow(r: PopInRateDelayRowDbDto): PopInRateDelayRowDto {
  const needQty = Math.round(toNum(r.NeedQty));
  const delvInQty = Math.round(toNum(r.DelvInQty));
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
    outQty: Math.round(toNum(r.OutQty)),
    shortQty: Math.max(0, needQty - delvInQty),
    flowSrt: toStr(r.FlowSrt),
    flowEnd: toStr(r.FlowEnd),
    delayDays: toNum(r.DelayDays),
  };
}
