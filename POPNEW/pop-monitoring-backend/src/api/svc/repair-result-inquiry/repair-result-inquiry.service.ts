import { Injectable } from '@nestjs/common';
import {
  RepairResultInquiryRow,
  SvcRepairResultInquiryRepository,
} from './repair-result-inquiry.repository';
import { RepairResultInquiryQueryDto } from './dto/request';

function ymdCompact(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** 무필터 전체스캔 방지: 최근 90일(오늘 기준) YYYYMMDD 범위 (process-cost-inquiry normalizeQuery 패턴). */
function recentDays90(): { fr: string; to: string } {
  const to = new Date();
  const fr = new Date(to.getTime() - 90 * 86400000);
  return { fr: ymdCompact(fr), to: ymdCompact(to) };
}

@Injectable()
export class SvcRepairResultInquiryService {
  constructor(private readonly repo: SvcRepairResultInquiryRepository) {}
  async list(
    params: RepairResultInquiryQueryDto,
  ): Promise<{ total: number; rows: RepairResultInquiryRow[] }> {
    // 안전장치: 원 SP는 조회조건이 전부 공백이면 전체기간을 스캔한다.
    // 검색조건이 전혀 없으면 완료일(FinishDate)을 최근 90일로 강제해 대량행 조회를 방지한다.
    const hasFilter = Boolean(
      params.custSeq ||
        params.recvNo ||
        params.bizUnit ||
        params.finishDateFrom ||
        params.finishDateTo ||
        params.workOrderDateFrom ||
        params.workOrderDateTo,
    );
    const fallback = hasFilter ? null : recentDays90();
    const query: RepairResultInquiryQueryDto = fallback
      ? { ...params, finishDateFrom: fallback.fr, finishDateTo: fallback.to }
      : params;
    const rows = await this.repo.query(query);
    return { total: rows.length, rows };
  }
}
