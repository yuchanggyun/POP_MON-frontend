import { Injectable } from '@nestjs/common';
import { SvcPartsUsageRepository } from './parts-usage.repository';
import { recentDays90 } from '../_shared/date-guard';

function toStr(v: string | undefined): string {
  return (v ?? '').trim();
}

@Injectable()
export class SvcPartsUsageService {
  constructor(private readonly repo: SvcPartsUsageRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    // 안전장치: 다른 8개 svc 조회 화면과 동일 패턴(P2) — 원 SP는 조회조건이 전부 공백이면
    // 전체기간(약 16.7k행)을 스캔한다. 검색조건이 전혀 없으면 접수일(RecvDate)을 최근 90일로
    // 강제해 API 직접 호출 등 프론트 우회 시에도 백엔드가 독립적으로 대량조회를 방지한다.
    // 프론트는 이미 30일 기본을 보내므로(정상 경로 무영향) 이 가드는 방어선 목적.
    const hasFilter = Boolean(
      toStr(params.bizUnit) ||
        toStr(params.recvNo) ||
        toStr(params.recvDateFr) ||
        toStr(params.recvDateTo) ||
        toStr(params.recvDeptSeq) ||
        toStr(params.recvEmpSeq) ||
        toStr(params.custSeq) ||
        toStr(params.asProcCd) ||
        toStr(params.itemSeq) ||
        toStr(params.itemNo) ||
        toStr(params.smExpKind) ||
        toStr(params.lotNo) ||
        toStr(params.serialNo),
    );
    let query = params;
    if (!hasFilter) {
      const { fr, to } = recentDays90();
      query = { ...params, recvDateFr: fr, recvDateTo: to };
    }
    const rows = await this.repo.query(query);
    return { total: rows.length, rows };
  }
}
