import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { UnitProgressRepository } from './unit-progress.repository';
import {
  assembleDetail,
  assembleUnits,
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
    const sp1Rows = await this.repository.fetchUnits({
      factUnit: query.factUnit ?? 0,
      month: query.month ?? '',
      modelSeq: query.modelSeq ?? 0,
      serialNo: (query.serialNo ?? '').trim(),
    });
    const progress = await this.repository.fetchProgress(
      sp1Rows.map((r) => r.ProdPlanSeq),
    );
    const units = assembleUnits(sp1Rows, progress);
    this.logger.debug(
      { event: 'svc.unit_progress.units', factUnit: query.factUnit, month: query.month, total: units.length },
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
