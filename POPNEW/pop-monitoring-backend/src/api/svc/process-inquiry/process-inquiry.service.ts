import { Injectable } from '@nestjs/common';
import {
  ProcessInquiryQuery,
  ProcessInquiryRow,
  SvcProcessInquiryRepository,
} from './process-inquiry.repository';

function numOrUndef(v: string | undefined): number | undefined {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

@Injectable()
export class SvcProcessInquiryService {
  constructor(private readonly repo: SvcProcessInquiryRepository) {}

  async list(raw: Record<string, string>): Promise<{ total: number; rows: ProcessInquiryRow[] }> {
    const q: ProcessInquiryQuery = {
      procSeq: numOrUndef(raw.procSeq),
      recvNo: raw.recvNo || undefined,
      procNo: raw.procNo || undefined,
      serialNo: raw.serialNo || undefined,
      itemNo: raw.itemNo || undefined,
      itemName: raw.itemName || undefined,
      lotNo: raw.lotNo || undefined,
      custSeq: numOrUndef(raw.custSeq),
      procState: numOrUndef(raw.procState),
      bizUnit: numOrUndef(raw.bizUnit),
      smExpKind: numOrUndef(raw.smExpKind),
      umGuarantType: numOrUndef(raw.umGuarantType),
      asProcCd: numOrUndef(raw.asProcCd),
      umCostType: numOrUndef(raw.umCostType),
      procDateFrom: raw.procDateFrom || undefined,
      procDateTo: raw.procDateTo || undefined,
    };

    // 안전장치: 원 SP는 조회조건이 전부 공백이면 전체기간(19990101~99991231)을 스캔한다.
    // 웹에서는 검색조건(접수/처리번호·호기·품번·LotNo·처리일자)이 전혀 없으면
    // 최근 90일로 강제 제한해 대량행 조회를 방지한다.
    const hasFilter = Boolean(
      q.procSeq ||
        q.recvNo ||
        q.procNo ||
        q.serialNo ||
        q.itemNo ||
        q.itemName ||
        q.lotNo ||
        q.custSeq ||
        q.procDateFrom,
    );
    if (!hasFilter) {
      const to = new Date();
      const from = new Date(to.getTime() - 90 * 86400000);
      q.procDateFrom = ymdCompact(from);
      q.procDateTo = ymdCompact(to);
    }

    const rows = await this.repo.query(q);
    return { total: rows.length, rows };
  }
}
