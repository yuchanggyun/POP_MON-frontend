import { Injectable } from '@nestjs/common';
import { SvcProcessInquiryRepository } from './process-inquiry.repository';

@Injectable()
export class SvcProcessInquiryService {
  constructor(private readonly repo: SvcProcessInquiryRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
