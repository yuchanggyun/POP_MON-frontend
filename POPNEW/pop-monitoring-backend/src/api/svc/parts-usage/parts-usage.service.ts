import { Injectable } from '@nestjs/common';
import { SvcPartsUsageRepository } from './parts-usage.repository';

@Injectable()
export class SvcPartsUsageService {
  constructor(private readonly repo: SvcPartsUsageRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
