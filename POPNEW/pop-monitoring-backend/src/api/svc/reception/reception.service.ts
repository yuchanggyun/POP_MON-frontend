import { Injectable } from '@nestjs/common';
import { SvcReceptionRepository } from './reception.repository';

const toRecvSeq = (v: string | undefined): number => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isInteger(n) && n > 0 ? n : 0;
};

@Injectable()
export class SvcReceptionService {
  constructor(private readonly repo: SvcReceptionRepository) {}

  /**
   * 서비스접수 단건 조회 (RecvSeq 필수 — 목록화면 reception-inquiry에서 Jump하는 용도의
   * 원 SP 계약 그대로 재현). RecvSeq 미지정/0이면 조회하지 않고 빈 결과를 반환한다.
   */
  async detail(
    query: Record<string, string>,
  ): Promise<{ master: Record<string, unknown> | null; items: Record<string, unknown>[] }> {
    const recvSeq = toRecvSeq(query.recvSeq);
    if (recvSeq === 0) {
      return { master: null, items: [] };
    }
    const [masterRows, items] = await Promise.all([
      this.repo.queryMaster(recvSeq),
      this.repo.queryItems(recvSeq),
    ]);
    return { master: masterRows[0] ?? null, items };
  }
}
