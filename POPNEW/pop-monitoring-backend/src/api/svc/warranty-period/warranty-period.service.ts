import { BadRequestException, Injectable } from '@nestjs/common';
import { SvcWarrantyPeriodRepository, WarrantyPeriodFilter } from './warranty-period.repository';
import { UpdateWarrantyDto } from './dto/update-warranty.dto';

@Injectable()
export class SvcWarrantyPeriodService {
  constructor(private readonly repo: SvcWarrantyPeriodRepository) {}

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
   * Phase 2 쓰기 게이트 OFF — 컨트롤러가 항상 먼저 403을 반환하므로 이 메서드는 게이트
   * 개방 전까지 호출되지 않는다. evdm_SSIASAssureSave UPDATE 분기 이식은 별도 태스크.
   * (svc-phase2-recipe.md STEP D)
   */
  async update(assureSeq: number, _dto: UpdateWarrantyDto): Promise<never> {
    throw new Error(
      `미구현: 쓰기 게이트 개방 시 evdm_SSIASAssureSave UPDATE 분기 이식 필요 (AssureSeq=${assureSeq})`,
    );
  }

  /**
   * Phase 2 쓰기 게이트 OFF — 위와 동일. evdm_SSIASAssureSave DELETE 분기 대응.
   */
  async remove(assureSeq: number): Promise<never> {
    throw new Error(
      `미구현: 쓰기 게이트 개방 시 evdm_SSIASAssureSave DELETE 분기 이식 필요 (AssureSeq=${assureSeq})`,
    );
  }
}
