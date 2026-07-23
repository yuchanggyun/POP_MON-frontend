import { Injectable } from '@nestjs/common';
import { SvcReceptionInquiryRepository } from './reception-inquiry.repository';

@Injectable()
export class SvcReceptionInquiryService {
  constructor(private readonly repo: SvcReceptionInquiryRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
