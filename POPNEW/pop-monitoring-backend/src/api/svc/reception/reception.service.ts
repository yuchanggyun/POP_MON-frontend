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
   * 판매이력 탭 조회 — serialNo/lotNo/bizUnit 는 원 SP 가 원문 LIKE·등치로 쓰므로
   * 마스터 실값 그대로 전달한다(레포 상수 주석 참조). bizUnit 미지정(0)이면 SP 가
   * `BizUnit=0` 등치로 0행이 나오는 죽은 조회라 호출하지 않고 빈 배열을 반환한다.
   */
  async salesHistory(query: Record<string, string>): Promise<Record<string, unknown>[]> {
    const bizUnit = toRecvSeq(query.bizUnit);
    if (bizUnit === 0) return [];
    return this.repo.querySalesHistory({
      custSeq: toRecvSeq(query.custSeq),
      serialNo: query.serialNo ?? '',
      lotNo: query.lotNo ?? '',
      bizUnit,
    });
  }

  /** 출고요청부품 탭 조회(조회 전용) — recvSeq 미지정/0이면 빈 결과. */
  async inOutReq(query: Record<string, string>): Promise<Record<string, unknown>[]> {
    const recvSeq = toRecvSeq(query.recvSeq);
    if (recvSeq === 0) return [];
    return this.repo.queryInOutReq(recvSeq);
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
