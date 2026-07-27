import { Injectable } from '@nestjs/common';
import { SvcReceptionRepository } from './reception.repository';
import { ReceptionWriteRepository, ReceptionWriteInput } from './reception.write.repository';

const toRecvSeq = (v: string | undefined): number => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isInteger(n) && n > 0 ? n : 0;
};

@Injectable()
export class SvcReceptionService {
  constructor(
    private readonly repo: SvcReceptionRepository,
    private readonly writeRepo: ReceptionWriteRepository,
  ) {}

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

  /**
   * 서비스접수 신규 저장 — Task C1. evdm_SSIASCustRecvCheck→Save EXEC 위임(2단, Check가 채번한
   * RecvSeq/RecvNo를 Save에 반영). 게이트는 컨트롤러가 담당(SVC_WRITE_ENABLED 미설정 시
   * 컨트롤러에서 먼저 403, 이 메서드 도달 자체가 차단됨 — 컨트롤러는 이 태스크 범위 밖).
   * 범위=신규 INSERT(WorkingTag='A')만. 수정/삭제는 범위 밖(ReceptionWriteRepository 주석 참조).
   */
  async save(dto: ReceptionWriteInput): Promise<{ recvSeq: number; recvNo: string }> {
    return this.writeRepo.write(dto);
  }
}
