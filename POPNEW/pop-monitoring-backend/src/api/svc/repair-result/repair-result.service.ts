import { Injectable } from '@nestjs/common';
import { RepairResultQueryDto } from './dto/repair-result-query.dto';
import { RepairResultRow, SvcRepairResultRepository } from './repair-result.repository';
import {
  RepairResultWriteInput,
  RepairResultWriteOutput,
  RepairResultWriteRepository,
} from './repair-result.write.repository';

@Injectable()
export class SvcRepairResultService {
  constructor(
    private readonly repo: SvcRepairResultRepository,
    private readonly writeRepo: RepairResultWriteRepository,
  ) {}

  async list(query: RepairResultQueryDto): Promise<{ total: number; rows: RepairResultRow[] }> {
    const rows = await this.repo.query({ recvSeq: query.recvSeq, userSeq: query.userSeq });
    return { total: rows.length, rows };
  }

  /**
   * 정비처리결과 저장(Task D1) — 게이트는 컨트롤러(`SVC_WRITE_ENABLED`) 소관, 여기서는
   * 건드리지 않는다. 실제 저장 로직은 `RepairResultWriteRepository.write()`에 위임.
   */
  async save(input: RepairResultWriteInput): Promise<RepairResultWriteOutput> {
    return this.writeRepo.write(input);
  }
}
