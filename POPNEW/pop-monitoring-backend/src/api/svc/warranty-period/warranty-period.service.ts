import { Injectable } from '@nestjs/common';
import { SvcWarrantyPeriodRepository, WarrantyPeriodFilter } from './warranty-period.repository';
import { UpdateWarrantyDto } from './dto/update-warranty.dto';

@Injectable()
export class SvcWarrantyPeriodService {
  constructor(private readonly repo: SvcWarrantyPeriodRepository) {}

  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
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
