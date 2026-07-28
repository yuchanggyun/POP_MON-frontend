import { BadRequestException, Injectable } from '@nestjs/common';
import {
  REPAIR_ORDER_INQUIRY_TIMEOUT_MS,
  RepairOrderInquiryFilter,
  RepairOrderRow,
  SvcRepairOrderInquiryRepository,
} from './repair-order-inquiry.repository';
import { recentDays90 } from '../_shared/date-guard';

/**
 * FIX2(svcw-query-fix) — 격리된 전용 풀(mssql.requestWithTimeout)에서도 상한(120s)을 넘기면
 * tedious가 여전히 자신의 ETIMEOUT을 던진다(repair-order-inquiry.repository.ts 주석 참조).
 * mssql 패키지의 RequestError는 `.code === 'ETIMEOUT'`을 갖는다(tedious/lib/connection.js:1314).
 */
function isMssqlTimeoutError(e: unknown): e is Error & { code: 'ETIMEOUT' } {
  return e instanceof Error && (e as { code?: unknown }).code === 'ETIMEOUT';
}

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
    // FIX2(svcw-query-fix): SP 자체가 90~100s대라 전용 풀 상한(120s)도 넘길 수 있다.
    // 500으로 흘리면 전역 예외필터가 message를 마스킹해 사용자가 원인을 알 수 없다(근본원인#2).
    const rows = await this.repo.query(filter).catch((e: unknown) => {
      if (isMssqlTimeoutError(e)) {
        throw new BadRequestException(
          `조회가 실행 상한(${Math.round(REPAIR_ORDER_INQUIRY_TIMEOUT_MS / 1000)}초)을 넘어 중단했습니다. ` +
            '조회기간을 줄이거나 거래처·품번·접수번호 등 조건을 더 좁혀 다시 조회하세요.',
        );
      }
      throw e;
    });
    return { total: rows.length, rows };
  }
}
