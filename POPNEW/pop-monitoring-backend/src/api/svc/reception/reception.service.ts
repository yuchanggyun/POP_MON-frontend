import { Injectable } from '@nestjs/common';
import { SvcReceptionRepository } from './reception.repository';

@Injectable()
export class SvcReceptionService {
  constructor(private readonly repo: SvcReceptionRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
