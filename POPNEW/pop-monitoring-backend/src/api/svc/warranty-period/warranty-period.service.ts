import { Injectable } from '@nestjs/common';
import { SvcWarrantyPeriodRepository } from './warranty-period.repository';

@Injectable()
export class SvcWarrantyPeriodService {
  constructor(private readonly repo: SvcWarrantyPeriodRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
