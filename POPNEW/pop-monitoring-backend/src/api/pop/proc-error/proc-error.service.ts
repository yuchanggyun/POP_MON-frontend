import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ProcErrorDashboardQueryDto } from './dto/request';
import { ProcErrorRepository } from './proc-error.repository';
import {
  DashboardResult,
  assembleDashboard,
  factUnitBuckets,
  filterByFactUnit,
} from './proc-error.util';

export type ProcErrorDashboard = DashboardResult & { generatedAt: string };

@Injectable()
export class ProcErrorService {
  constructor(
    private readonly repository: ProcErrorRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ProcErrorService.name);
  }

  async fetchDashboard(
    query: ProcErrorDashboardQueryDto,
  ): Promise<ProcErrorDashboard> {
    const [allRows, allDeptRows, factUnitRows] = await Promise.all([
      this.repository.findErrorRows({ from: query.from, to: query.to }),
      this.repository.findDeptRows(),
      this.repository.findFactUnitNames(),
    ]);
    const names = new Map(
      factUnitRows.map((f) => [f.factUnit, f.factUnitName]),
    );

    const rows = filterByFactUnit(allRows, query.factUnit);
    // 부서 처리상태/집계는 필터된 이상 건에 속한 것만
    const rowSeqs = new Set(rows.map((r) => r.ProcStopSeq));
    const deptRows = allDeptRows.filter((d) => rowSeqs.has(d.ProcStopSeq));

    const dashboard = assembleDashboard(rows, deptRows, names, new Date());
    // 사업장 탭 버킷은 필터와 무관한 전체(기간 필터는 반영) 분포
    dashboard.factUnits = factUnitBuckets(allRows, names);

    this.logger.debug(
      {
        event: 'svc.proc_error.dashboard',
        factUnit: query.factUnit ?? 0,
        total: dashboard.summary.total,
        open: dashboard.summary.open,
      },
      'dashboard assembled',
    );
    return { ...dashboard, generatedAt: new Date().toISOString() };
  }
}
