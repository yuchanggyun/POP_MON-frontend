import { BadRequestException, Injectable } from '@nestjs/common';
import { SvcWarrantyPeriodRepository, WarrantyPeriodFilter } from './warranty-period.repository';
import { WarrantyWriteRepository } from './warranty-period.write.repository';
import { UpdateWarrantyDto } from './dto/update-warranty.dto';

@Injectable()
export class SvcWarrantyPeriodService {
  constructor(
    private readonly repo: SvcWarrantyPeriodRepository,
    private readonly writeRepo: WarrantyWriteRepository,
  ) {}

  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    // 안전장치: 원 SP(evdm_SSIASAssureQuery)는 6개 원천(거래명세서/기타출고/수출Invoice/
    // 서비스접수/서비스처리/배달검수보고서확정)을 UNION-INSERT로 임시테이블에 적재하는데,
    // 그 INSERT 단계에서 일자(AssureDate/InOutDate)는 전혀 필터링되지 않는다(SP 소스 실측 —
    // 날짜조건은 주석 처리돼 있고, 최종 SELECT 단계에서만 적용됨). 즉 일자를 아무리 좁혀도
    // SP 내부 스캔 비용 자체는 줄지 않는다(90일 강제가 process-cost-inquiry 패턴과 달리
    // 실효성이 없음) — 실측 무필터 620,535행. 그래서 이 화면은 90일 강제 대신
    // "검색조건 1개 이상 필수"로 막는다(repair-result의 recvSeq 필수 패턴과 동일 취지).
    const hasFilter = Object.values(params).some((v) => v !== undefined && v !== null && v !== '' && v !== '0');
    if (!hasFilter) {
      throw new BadRequestException('검색 조건을 1개 이상 지정하세요');
    }
    const rows = await this.repo.query(params as WarrantyPeriodFilter);
    return { total: rows.length, rows: rows as unknown as Record<string, unknown>[] };
  }

  /**
   * evdm_SSIASAssureCheck→Save(UPDATE 분기) EXEC 위임 — Task B1.
   * 게이트는 컨트롤러가 담당(SVC_WRITE_ENABLED 미설정 시 컨트롤러에서 먼저 403, 이 메서드
   * 도달 자체가 차단됨). dto의 5필드(AssureDateFr/To·Remark·BuyerSellDate·BuyerCustSeq)는
   * SP가 무조건 덮어쓰는 전체 대체 semantics이므로 호출측(프론트 수정 패널)이 항상
   * 현재값+수정값을 전부 채워 보내야 한다(WarrantyWriteRepository 주석 참조).
   */
  async update(assureSeq: number, dto: UpdateWarrantyDto): Promise<{ ok: boolean }> {
    return this.writeRepo.write({
      mode: 'update',
      assureSeq,
      assureDateFr: dto.assureDateFr,
      assureDateTo: dto.assureDateTo,
      remark: dto.remark,
      buyerSellDate: dto.buyerSellDate,
      buyerCustSeq: dto.buyerCustSeq,
      userSeq: dto.userSeq,
    });
  }

  /**
   * evdm_SSIASAssureCheck→Save(DELETE 분기) EXEC 위임 — Task B1. 위 update와 동일하게
   * 게이트는 컨트롤러 담당. userSeq(감사 귀속, FIX2)는 컨트롤러가 쿼리파라미터로 받아 전달.
   */
  async remove(assureSeq: number, userSeq?: number): Promise<{ ok: boolean }> {
    return this.writeRepo.write({ mode: 'delete', assureSeq, userSeq });
  }
}
