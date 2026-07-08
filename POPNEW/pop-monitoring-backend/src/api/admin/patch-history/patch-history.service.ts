import { Injectable } from '@nestjs/common';
import {
  ItemRow, ModuleRow, PatchHistoryRepository, SummaryRow, WorkRow,
} from './patch-history.repository';

@Injectable()
export class PatchHistoryService {
  constructor(private readonly repo: PatchHistoryRepository) {}

  private defaultFrom(): string {
    // 기본: 최근 6개월. 결정성 위해 to 기준으로 역산은 컨트롤러 아닌 여기서.
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    return d.toISOString().slice(0, 10);
  }
  private defaultTo(): string {
    const d = new Date();
    d.setDate(d.getDate() + 1); // 오늘 포함
    return d.toISOString().slice(0, 10);
  }

  works(p: { from?: string; to?: string; module?: string; evdmOnly?: boolean; keyword?: string; failOnly?: boolean }): Promise<WorkRow[]> {
    return this.repo.listWorks({
      from: p.from || this.defaultFrom(), to: p.to || this.defaultTo(),
      module: p.module || undefined, evdmOnly: !!p.evdmOnly, keyword: p.keyword || undefined, failOnly: !!p.failOnly,
    });
  }
  items(dbPatchSeq: number, dbWorkSeq: number): Promise<ItemRow[]> {
    return this.repo.listItems(dbPatchSeq, dbWorkSeq);
  }
  summary(p: { from?: string; to?: string; groupBy?: string; evdmOnly?: boolean }): Promise<SummaryRow[]> {
    return this.repo.summary({
      from: p.from || this.defaultFrom(), to: p.to || this.defaultTo(),
      groupBy: p.groupBy === 'module' ? 'module' : 'month', evdmOnly: !!p.evdmOnly,
    });
  }
  modules(): Promise<ModuleRow[]> { return this.repo.listModules(); }
}
