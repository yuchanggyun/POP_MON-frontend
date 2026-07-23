import { Injectable } from '@nestjs/common';
import { SvcRepairOrderInquiryRepository } from './repair-order-inquiry.repository';

@Injectable()
export class SvcRepairOrderInquiryService {
  constructor(private readonly repo: SvcRepairOrderInquiryRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
