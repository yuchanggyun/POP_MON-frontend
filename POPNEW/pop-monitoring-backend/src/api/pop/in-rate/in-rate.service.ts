import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { PopInRateRepository } from './in-rate.repository';
import { PopInRateQueryDto } from './dto/request';
import {
  PopInRateFiltersResponseDto,
  PopInRateResponseDto,
  PopInRateRowDto,
} from './dto/response';
import { PopInRateRowDbDto } from './dto/internal/in-rate-row.db.dto';

@Injectable()
export class PopInRateService {
  constructor(
    private readonly repository: PopInRateRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PopInRateService.name);
  }

  async findInRate(query: PopInRateQueryDto): Promise<PopInRateResponseDto> {
    const params = {
      factUnit: query.factUnit ?? 3,
      specSeq: query.specSeq ?? 0,
      modelSeq: query.modelSeq ?? 0,
      serialNo: (query.serialNo ?? '').trim(),
    };
    const dbRows = await this.repository.findRows(params);
    const rows = dbRows.map((r) => this.toRow(r));

    this.logger.debug(
      {
        event: 'svc.pop_in_rate.result',
        operation: 'pop_in_rate',
        ...params,
        total: rows.length,
      },
      'in-rate rows',
    );

    return { total: rows.length, rows };
  }

  async findFilters(): Promise<PopInRateFiltersResponseDto> {
    const db = await this.repository.findFilters();
    return {
      factUnits: db.factUnits.map((f) => ({
        factUnit: Number(f.FactUnit),
        factUnitName: String(f.FactUnitName ?? '').trim(),
        bizUnit: Number(f.BizUnit),
      })),
      specs: db.specs.map((s) => ({
        specSeq: Number(s.SpecSeq),
        specName: String(s.SpecName ?? '').trim(),
        bizUnit: Number(s.BizUnit),
      })),
      models: db.models.map((m) => ({
        modelSeq: Number(m.ModelSeq),
        modelName: String(m.ModelName ?? '').trim(),
        bizUnit: Number(m.BizUnit),
      })),
    };
  }

  private toRow(r: PopInRateRowDbDto): PopInRateRowDto {
    return {
      bizUnit: Number(r.BizUnit),
      specSeq: Number(r.SpecSeq),
      modelSeq: Number(r.ModelSeq),
      modelName: String(r.ModelName ?? '').trim(),
      serialNo: String(r.SerialNo ?? ''),
      procTypeName1: r.ProcTypeName1,
      inRate1: r.InRate1,
      inQty1: r.InQty1,
      procTypeName2: r.ProcTypeName2,
      inRate2: r.InRate2,
      inQty2: r.InQty2,
      procTypeName3: r.ProcTypeName3,
      inRate3: r.InRate3,
      inQty3: r.InQty3,
      procTypeName4: r.ProcTypeName4,
      inRate4: r.InRate4,
      inQty4: r.InQty4,
      procTypeName5: r.ProcTypeName5,
      inRate5: r.InRate5,
      inQty5: r.InQty5,
    };
  }
}
