import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { UnitProgressRepository } from './unit-progress.repository';
import {
  assembleDetail,
  assembleUnits,
  dedupeAndRenumber,
  monthRange,
  type RawUnitRow,
  type UnitDetail,
  type UnitListItem,
} from './unit-progress.util';
import {
  UnitProgressFiltersQueryDto,
  UnitProgressUnitsQueryDto,
} from './dto/request/unit-progress.query.dto';

@Injectable()
export class UnitProgressService {
  constructor(
    private readonly repository: UnitProgressRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(UnitProgressService.name);
  }

  async findFilters(query: UnitProgressFiltersQueryDto): Promise<{
    factUnits: { factUnit: number; factUnitName: string }[];
    models: { modelSeq: number; modelName: string }[];
  }> {
    const [factUnits, models] = await Promise.all([
      this.repository.fetchFactUnits(),
      this.repository.fetchModels(query.factUnit ?? 0),
    ]);
    return {
      factUnits: factUnits.map((f) => ({
        factUnit: Number(f.FactUnit),
        factUnitName: String(f.FactUnitName ?? '').trim(),
      })),
      models: models.map((m) => ({
        modelSeq: Number(m.ModelSeq),
        modelName: String(m.ModelName ?? '').trim() || String(m.ModelSeq),
      })),
    };
  }

  async findUnits(query: UnitProgressUnitsQueryDto): Promise<{
    total: number;
    units: UnitListItem[];
  }> {
    const factUnit = query.factUnit ?? 0;
    const modelSeq = query.modelSeq ?? 0;
    const serialNo = (query.serialNo ?? '').trim();

    // 작업월 범위 결정 — monthFrom/monthTo 우선, 없으면 month(하위호환), 없으면 당월
    const now = new Date();
    const cur = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const from = (query.monthFrom ?? query.month ?? '').trim() || (query.monthTo ?? '').trim() || cur;
    const to = (query.monthTo ?? query.month ?? '').trim() || (query.monthFrom ?? '').trim() || cur;
    const months = monthRange(from, to);
    const effMonths = months.length > 0 ? months : [cur];
    if (months.length === 12 && from !== to) {
      this.logger.warn(
        { event: 'svc.unit_progress.months_capped', from, to },
        '작업월 범위 12개월 초과 — 앞 12개월로 제한',
      );
    }

    // 월별 SP 호출 후 병합 (단일 월이면 SP 결과 그대로 = 파리티 유지, 다월이면 중복제거·재번호)
    const perMonth = await Promise.all(
      effMonths.map((month) =>
        this.repository.fetchUnits({ factUnit, month, modelSeq, serialNo }),
      ),
    );
    const rawRows: RawUnitRow[] = perMonth.flat();
    const merged = effMonths.length <= 1 ? rawRows : dedupeAndRenumber(rawRows);

    const progress = await this.repository.fetchProgress(
      merged.map((r) => r.ProdPlanSeq),
    );
    const units = assembleUnits(merged, progress);
    this.logger.debug(
      {
        event: 'svc.unit_progress.units',
        factUnit,
        months: effMonths,
        total: units.length,
      },
      'units',
    );
    return { total: units.length, units };
  }

  async findDetail(prodPlanSeq: number): Promise<UnitDetail> {
    const input = await this.repository.fetchDetail(prodPlanSeq);
    if (input.planRows.length === 0) {
      throw new NotFoundException(`생산계획 ${prodPlanSeq}의 공정 계획이 없습니다.`);
    }
    return assembleDetail(input, new Date());
  }
}
