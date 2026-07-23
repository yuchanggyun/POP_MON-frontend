import { Injectable } from '@nestjs/common';
import {
  RawProcessCostRow,
  SvcProcessCostInquiryRepository,
} from './process-cost-inquiry.repository';
import {
  ProcessCostInquiryQuery,
  normalizeQuery,
} from './process-cost-inquiry.util';

@Injectable()
export class SvcProcessCostInquiryService {
  constructor(private readonly repo: SvcProcessCostInquiryRepository) {}

  async list(
    query: ProcessCostInquiryQuery,
  ): Promise<{ total: number; rows: RawProcessCostRow[] }> {
    const filter = normalizeQuery(query);
    const rows = await this.repo.query(filter);
    return { total: rows.length, rows };
  }
}
