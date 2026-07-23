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

@Injectable()
export class SvcRepairOrderInquiryService {
  constructor(private readonly repo: SvcRepairOrderInquiryRepository) {}

  async list(
    query: Record<string, string>,
  ): Promise<{ total: number; rows: RepairOrderRow[] }> {
    const filter: RepairOrderInquiryFilter = {
      frDate: toYmd(query.frDate),
      toDate: toYmd(query.toDate),
      custSeq: toInt(query.custSeq),
      itemNo: toStr(query.itemNo),
      recvNo: toStr(query.recvNo),
      bizUnit: toInt(query.bizUnit),
      workOrderDateFr: toYmd(query.workOrderDateFr),
      workOrderDateTo: toYmd(query.workOrderDateTo),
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
