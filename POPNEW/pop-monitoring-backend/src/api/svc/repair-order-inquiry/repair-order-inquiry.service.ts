import { Injectable } from '@nestjs/common';
import {
  RepairOrderInquiryFilter,
  RepairOrderRow,
  SvcRepairOrderInquiryRepository,
} from './repair-order-inquiry.repository';

function toInt(v: string | undefined, fallback = 0): number {
  if (v === undefined || v.trim() === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function toStr(v: string | undefined): string {
  return (v ?? '').trim();
}

/** 'YYYY-MM-DD' → 'YYYYMMDD' (하이픈 없으면 그대로) */
function toYmd(v: string | undefined): string {
  return toStr(v).replace(/-/g, '');
}

function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** 무필터 전체스캔 방지: 최근 90일(오늘 기준) YYYYMMDD 범위. */
function recentDays90(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date(to.getTime() - 90 * 86400000);
  return { fr: ymdCompact(fr), to: ymdCompact(to) };
}

@Injectable()
export class SvcRepairOrderInquiryService {
  constructor(private readonly repo: SvcRepairOrderInquiryRepository) {}

  async list(
    query: Record<string, string>,
  ): Promise<{ total: number; rows: RepairOrderRow[] }> {
    const frDate = toYmd(query.frDate);
    const toDate = toYmd(query.toDate);
    const workOrderDateFr = toYmd(query.workOrderDateFr);
    const workOrderDateTo = toYmd(query.workOrderDateTo);

    // 안전장치: 원 SP는 조회조건(완료일자/지시일자 포함)이 전부 공백이면 전체기간을 스캔한다.
    // 검색조건이 전혀 없으면 완료일자(FinishDate) 범위를 최근 90일로 강제해 대량행 조회를 방지한다.
    const hasFilter = Boolean(
      frDate ||
        toDate ||
        toInt(query.custSeq) ||
        toStr(query.itemNo) ||
        toStr(query.recvNo) ||
        toInt(query.bizUnit) ||
        workOrderDateFr ||
        workOrderDateTo ||
        toInt(query.chargeType) ||
        toInt(query.itemSeq) ||
        toInt(query.costType) ||
        toStr(query.lotNo),
    );
    const finishDateFallback = hasFilter ? { fr: '', to: '' } : recentDays90();

    const filter: RepairOrderInquiryFilter = {
      frDate: frDate || finishDateFallback.fr,
      toDate: toDate || finishDateFallback.to,
      custSeq: toInt(query.custSeq),
      itemNo: toStr(query.itemNo),
      recvNo: toStr(query.recvNo),
      bizUnit: toInt(query.bizUnit),
      workOrderDateFr,
      workOrderDateTo,
      chargeType: toInt(query.chargeType),
      itemSeq: toInt(query.itemSeq),
      costType: toInt(query.costType),
      lotNo: toStr(query.lotNo),
      userSeq: toInt(query.userSeq),
    };
    const rows = await this.repo.query(filter);
    return { total: rows.length, rows };
  }
}
