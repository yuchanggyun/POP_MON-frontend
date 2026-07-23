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

@Injectable()
export class SvcReceptionInquiryService {
  constructor(private readonly repo: SvcReceptionInquiryRepository) {}

  async list(query: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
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
      recvDateFr: toYmd(query.recvDateFr, '19990101'),
      recvDateTo: toYmd(query.recvDateTo, '99991231'),
      reqDateFr: toYmd(query.reqDateFr, '19990101'),
      reqDateTo: toYmd(query.reqDateTo, '99991231'),
    };
    const rows = await this.repo.query(filter);
    return { total: rows.length, rows };
  }
}
