import { Injectable } from '@nestjs/common';
import { RepairResultQueryDto } from './dto/repair-result-query.dto';
import { RepairResultRow, SvcRepairResultRepository } from './repair-result.repository';

@Injectable()
export class SvcRepairResultService {
  constructor(private readonly repo: SvcRepairResultRepository) {}

  async list(query: RepairResultQueryDto): Promise<{ total: number; rows: RepairResultRow[] }> {
    const rows = await this.repo.query({ recvSeq: query.recvSeq, userSeq: query.userSeq });
    return { total: rows.length, rows };
  }
}
