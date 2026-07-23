import { Injectable } from '@nestjs/common';
import { SvcProcessInquiryTcRepository } from './process-inquiry-tc.repository';

@Injectable()
export class SvcProcessInquiryTcService {
  constructor(private readonly repo: SvcProcessInquiryTcRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
