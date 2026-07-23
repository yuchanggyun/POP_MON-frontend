import { Injectable } from '@nestjs/common';
import { SvcRepairResultInquiryRepository } from './repair-result-inquiry.repository';

@Injectable()
export class SvcRepairResultInquiryService {
  constructor(private readonly repo: SvcRepairResultInquiryRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
