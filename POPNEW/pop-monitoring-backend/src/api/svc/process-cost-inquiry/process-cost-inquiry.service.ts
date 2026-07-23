import { Injectable } from '@nestjs/common';
import { SvcProcessCostInquiryRepository } from './process-cost-inquiry.repository';

@Injectable()
export class SvcProcessCostInquiryService {
  constructor(private readonly repo: SvcProcessCostInquiryRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
