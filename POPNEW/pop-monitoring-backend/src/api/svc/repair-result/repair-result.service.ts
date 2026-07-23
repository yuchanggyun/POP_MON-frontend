import { Injectable } from '@nestjs/common';
import { SvcRepairResultRepository } from './repair-result.repository';

@Injectable()
export class SvcRepairResultService {
  constructor(private readonly repo: SvcRepairResultRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
