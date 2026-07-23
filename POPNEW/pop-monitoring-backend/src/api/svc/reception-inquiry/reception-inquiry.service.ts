import { Injectable } from '@nestjs/common';
import { ReceptionInquiryFilter, SvcReceptionInquiryRepository } from './reception-inquiry.repository';

const toInt = (v: string | undefined): number => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? Math.trunc(n) : 0;
};
const toStr = (v: string | undefined): string => (v ?? '').trim();
/** 'YYYY-MM-DD' → 'YYYYMMDD'. 미지정 시 fallback(SP 원 기본값 19990101/99991231 재현). */
const toYmd = (v: string | undefined, fallback: string): string => {
  const s = toStr(v).replace(/-/g, '');
  return s || fallback;
};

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
export class SvcReceptionInquiryService {
  constructor(private readonly repo: SvcReceptionInquiryRepository) {}

  async list(query: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    // 안전장치: 원 SP는 조회조건이 전부 공백이면 전체기간(19990101~99991231)을 스캔한다.
    // 프론트가 이미 기본 날짜를 보내더라도, API 직접 호출 등으로 필터가 전혀 없을 때
    // 백엔드가 독립적으로 최근 90일(RecvDate)로 강제해 대량행 조회를 방지한다.
    const hasFilter = Boolean(
      toInt(query.custSeq) ||
        toInt(query.recvDeptSeq) ||
        toInt(query.recvEmpSeq) ||
        toInt(query.deptSeq) ||
        toInt(query.empSeq) ||
        toInt(query.pjtSeq) ||
        toInt(query.bizUnit) ||
        toInt(query.itemSeq) ||
        toInt(query.smExpKind) ||
        toInt(query.asMClass) ||
        toInt(query.asLClass) ||
        toInt(query.asProcCd) ||
        toStr(query.recvNo) ||
        toStr(query.reqName) ||
        toStr(query.lotNo) ||
        toStr(query.serialNo) ||
        toStr(query.itemNo) ||
        toStr(query.suffName) ||
        toStr(query.recvDateFr) ||
        toStr(query.recvDateTo) ||
        toStr(query.reqDateFr) ||
        toStr(query.reqDateTo),
    );
    const recvDateFallback = hasFilter ? { fr: '19990101', to: '99991231' } : recentDays90();

    const filter: ReceptionInquiryFilter = {
      companySeq: 1,
      custSeq: toInt(query.custSeq),
      recvDeptSeq: toInt(query.recvDeptSeq),
      recvEmpSeq: toInt(query.recvEmpSeq),
      deptSeq: toInt(query.deptSeq),
      empSeq: toInt(query.empSeq),
      pjtSeq: toInt(query.pjtSeq),
      bizUnit: toInt(query.bizUnit),
      itemSeq: toInt(query.itemSeq),
      smExpKind: toInt(query.smExpKind),
      asMClass: toInt(query.asMClass),
      asLClass: toInt(query.asLClass),
      asProcCd: toInt(query.asProcCd),
      recvNo: toStr(query.recvNo),
      reqName: toStr(query.reqName),
      lotNo: toStr(query.lotNo),
      serialNo: toStr(query.serialNo),
      itemNo: toStr(query.itemNo),
      suffName: toStr(query.suffName),
      recvDateFr: toYmd(query.recvDateFr, recvDateFallback.fr),
      recvDateTo: toYmd(query.recvDateTo, recvDateFallback.to),
      reqDateFr: toYmd(query.reqDateFr, '19990101'),
      reqDateTo: toYmd(query.reqDateTo, '99991231'),
    };
    const rows = await this.repo.query(filter);
    return { total: rows.length, rows };
  }
}
